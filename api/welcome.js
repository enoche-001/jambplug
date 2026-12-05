// POST /api/welcome   Header: Authorization: Bearer <Firebase ID token of the new user>
// Emails a welcome message to the verified email of that user only. GET shows setup status.
// Vercel env vars: GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_API_KEY (the same apiKey as the website),
//                  ALLOWED_ORIGIN (website address), and optional APP_NAME, PORTAL_URL.
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function cors(req, res) {
  const list = String(process.env.ALLOWED_ORIGIN || '').split(/[\s,]+/).map((x) => { try { return new URL(x).origin; } catch (e) { return ''; } }).filter(Boolean);
  const o = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', o && list.includes(o) ? o : (list[0] || 'null'));
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  res.setHeader('Vary', 'Origin');
}
module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.status(200).json({ ok: true, service: 'welcome', gmailUserSet: !!process.env.GMAIL_USER, gmailAppPasswordSet: !!process.env.GMAIL_APP_PASSWORD, firebaseApiKeySet: !!process.env.FIREBASE_API_KEY, allowedOriginSet: !!process.env.ALLOWED_ORIGIN });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ ok: false, message: 'Missing token' });
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + process.env.FIREBASE_API_KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token })
    });
    const j = await r.json();
    const u = j.users && j.users[0];
    if (!u || !u.email) return res.status(401).json({ ok: false, message: 'Invalid token' });
    const app = process.env.APP_NAME || 'JambPlug';
    const site = String(process.env.PORTAL_URL || '').replace(/\/$/, '');
    const name = u.displayName || 'there';
    const nodemailer = require('nodemailer');
    const tx = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
    await tx.sendMail({
      from: `"${app}" <${process.env.GMAIL_USER}>`, to: u.email, subject: `Welcome to ${app}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1a3a6b">
        <h2>Welcome to ${esc(app)}, ${esc(name)} 🎉</h2>
        <p>Your account is ready. Sign in, choose your class and start practising.</p>
        ${site ? `<p><a href="${esc(site)}" style="background:#1a3a6b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none">Open ${esc(app)}</a></p>` : ''}
        <p style="color:#6b7fa3;font-size:13px">If you didn't create this account, you can ignore this email.</p></div>`
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    return res.status(500).json({ ok: false, message: String(e.message || e) });
  }
};

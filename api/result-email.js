// POST /api/result-email   Header: Authorization: Bearer <Firebase ID token of the student>
// Body: { title, subject, score, total, pct, grade, remark, seconds }
// Emails the result to the verified email of that signed-in student only.
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cors = require('./_cors');
module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return res.status(200).json({ ok: true, service: 'result-email', gmailUserSet: !!process.env.GMAIL_USER, gmailAppPasswordSet: !!process.env.GMAIL_APP_PASSWORD, firebaseApiKeySet: !!process.env.FIREBASE_API_KEY });
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    if (!token) return res.status(401).json({ ok: false, message: 'Please sign in again.' });
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + process.env.FIREBASE_API_KEY, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token })
    });
    const u = ((await r.json()).users || [])[0];
    if (!u || !u.email) return res.status(401).json({ ok: false, message: 'Please sign in again.' });
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
    const num = (x) => Math.max(0, Math.min(100000, Number(x) || 0));
    const pct = Math.min(100, num(b.pct)), secs = num(b.seconds);
    const app = 'PrepHub', site = String(process.env.PORTAL_URL || '').replace(/\/$/, '');
    const title = String(b.title || 'Exam').slice(0, 120);
    const nodemailer = require('nodemailer');
    const tx = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD } });
    await tx.sendMail({
      from: `"${app}" <${process.env.GMAIL_USER}>`, to: u.email, subject: `Your result: ${title} (${pct}%)`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1a3a6b">
        <h2>Hi ${esc(u.displayName || 'there')}, here is your result</h2>
        <p><b>${esc(title)}</b>${b.subject ? ' — ' + esc(b.subject) : ''}</p>
        <table style="border-collapse:collapse;font-size:15px">
          <tr><td style="padding:6px 16px 6px 0">Score</td><td><b>${num(b.score)} / ${num(b.total)}</b></td></tr>
          <tr><td style="padding:6px 16px 6px 0">Percentage</td><td><b>${pct}%</b></td></tr>
          <tr><td style="padding:6px 16px 6px 0">Grade</td><td><b>${esc(String(b.grade || '').slice(0, 4))}</b> ${esc(String(b.remark || '').slice(0, 30))}</td></tr>
          <tr><td style="padding:6px 16px 6px 0">Time</td><td>${Math.floor(secs / 60)}m ${secs % 60}s</td></tr></table>
        ${site ? `<p><a href="${esc(site)}/home.html" style="background:#1a3a6b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Practise again</a></p>` : ''}
        <p style="color:#6b7fa3;font-size:13px">Keep practising, every attempt makes you better.</p></div>`
    });
    return res.status(200).json({ ok: true });
  } catch (e) { console.error('[result-email]', e && e.message); return res.status(500).json({ ok: false, message: 'Something went wrong. Please try again.' }); }
};

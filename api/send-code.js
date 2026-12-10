// POST /api/send-code   Header: Authorization: Bearer <Firebase ID token>
// Emails a 6-digit verification code to that user's email and returns a signed token { ok, token }.
// Nothing is stored on the server: the token is an HMAC of (uid, expiry, code), so only the real code can match it.
const crypto = require('crypto');
const cors = require('./_cors');
const { esc, whoIs, transport, appName, mailHint } = require('./_mail');
const TTL = 10 * 60 * 1000;
const secret = () => process.env.CODE_SECRET || ('jp|' + (process.env.GMAIL_APP_PASSWORD || '') + '|' + (process.env.FIREBASE_API_KEY || ''));
const sign = (uid, exp, code) => crypto.createHmac('sha256', secret()).update(uid + '|' + exp + '|' + code).digest('hex');
const lastSent = new Map(); // best-effort cool-down per user (per server instance)
module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    const u = await whoIs(req);
    if (!u) return res.status(401).json({ ok: false, message: 'Invalid or missing token (is FIREBASE_API_KEY set in Vercel?)' });
    const now = Date.now();
    if (now - (lastSent.get(u.uid) || 0) < 30000) return res.status(429).json({ ok: false, message: 'Please wait a little before asking for another code.' });
    lastSent.set(u.uid, now);
    const code = String(crypto.randomInt(100000, 1000000)), exp = now + TTL, app = appName();
    await transport().sendMail({
      from: `"${app}" <${process.env.GMAIL_USER}>`, to: u.email, subject: `${code} is your ${app} verification code`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1a3a6b">
        <h2>Verify your email</h2>
        <p>Hi ${esc(u.name || 'there')}, enter this code in ${esc(app)} to finish creating your account:</p>
        <p style="font-size:34px;font-weight:700;letter-spacing:8px;background:#eef3fc;border-radius:10px;padding:14px 18px;display:inline-block;margin:6px 0">${code}</p>
        <p>It expires in 10 minutes.</p>
        <p style="color:#6b7fa3;font-size:13px">If you didn't create an account, you can ignore this email.</p></div>`
    });
    return res.status(200).json({ ok: true, token: exp + '.' + sign(u.uid, exp, code), email: u.email });
  } catch (e) {
    console.error('send-code failed:', e);
    return res.status(500).json({ ok: false, message: mailHint(e) });
  }
};

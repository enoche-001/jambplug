// POST /api/send-code   Body: { email, name }
// Emails a 6-digit code to that address BEFORE any account exists, and returns a signed token { ok, token }.
// Nothing is stored on the server: the token is an HMAC of (email, expiry, code), so only the real code matches it.
const crypto = require('crypto');
const cors = require('./_cors');
const { esc, transport, appName, mailHint } = require('./_mail');
const TTL = 10 * 60 * 1000;
const secret = () => process.env.CODE_SECRET || ('jp|' + (process.env.GMAIL_APP_PASSWORD || '') + '|' + (process.env.FIREBASE_API_KEY || ''));
const sign = (email, exp, code) => crypto.createHmac('sha256', secret()).update(email + '|' + exp + '|' + code).digest('hex');
const byEmail = new Map(), byIp = new Map(); // best-effort limits (per server instance)
module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
    const email = String(b.email || '').trim().toLowerCase(), name = String(b.name || '').trim().slice(0, 60);
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, message: 'That email does not look right.' });
    const now = Date.now(), ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'x';
    if (now - (byEmail.get(email) || 0) < 30000) return res.status(429).json({ ok: false, message: 'Please wait a little before asking for another code.' });
    const hits = (byIp.get(ip) || []).filter((t) => now - t < 3600e3);
    if (hits.length >= 12) return res.status(429).json({ ok: false, message: 'Too many codes requested. Try again later.' });
    byEmail.set(email, now); hits.push(now); byIp.set(ip, hits);
    const code = String(crypto.randomInt(100000, 1000000)), exp = now + TTL, app = appName();
    await transport().sendMail({
      from: `"${app}" <${process.env.GMAIL_USER}>`, to: email, subject: `${code} is your ${app} verification code`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1a3a6b">
        <h2>Verify your email</h2>
        <p>Hi ${esc(name || 'there')}, enter this code in ${esc(app)} to finish creating your account:</p>
        <p style="font-size:34px;font-weight:700;letter-spacing:8px;background:#eef3fc;border-radius:10px;padding:14px 18px;display:inline-block;margin:6px 0">${code}</p>
        <p>It expires in 10 minutes.</p>
        <p style="color:#6b7fa3;font-size:13px">If you didn't ask for this, you can ignore this email.</p></div>`
    });
    return res.status(200).json({ ok: true, token: exp + '.' + sign(email, exp, code) });
  } catch (e) {
    console.error('send-code failed:', e);
    return res.status(500).json({ ok: false, message: mailHint(e) });
  }
};

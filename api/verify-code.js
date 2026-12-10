// POST /api/verify-code   Header: Authorization: Bearer <Firebase ID token>   Body: { code, token }
// Checks the 6-digit code against the signed token from /api/send-code. Replies { ok: true } when it matches.
const crypto = require('crypto');
const cors = require('./_cors');
const { whoIs } = require('./_mail');
const secret = () => process.env.CODE_SECRET || ('jp|' + (process.env.GMAIL_APP_PASSWORD || '') + '|' + (process.env.FIREBASE_API_KEY || ''));
const sign = (uid, exp, code) => crypto.createHmac('sha256', secret()).update(uid + '|' + exp + '|' + code).digest('hex');
const tries = new Map(); // best-effort brute-force guard per user (per server instance)
module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    const u = await whoIs(req);
    if (!u) return res.status(401).json({ ok: false, message: 'Invalid or missing token' });
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } } b = b || {};
    const code = String(b.code || '').replace(/\D/g, ''), [expS, mac] = String(b.token || '').split('.'), exp = Number(expS);
    const t = tries.get(u.uid) || { n: 0, at: Date.now() };
    if (Date.now() - t.at > 10 * 60 * 1000) { t.n = 0; t.at = Date.now(); }
    if (t.n >= 6) return res.status(429).json({ ok: false, message: 'Too many wrong tries. Ask for a new code.' });
    if (code.length !== 6 || !exp || !mac) return res.status(400).json({ ok: false, message: 'Enter the 6-digit code.' });
    if (Date.now() > exp) return res.status(400).json({ ok: false, expired: true, message: 'That code has expired. Ask for a new one.' });
    const want = Buffer.from(sign(u.uid, exp, code)), got = Buffer.from(mac);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) { t.n++; tries.set(u.uid, t); return res.status(400).json({ ok: false, message: 'Wrong code. Check the email and try again.' }); }
    tries.delete(u.uid);
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(500).json({ ok: false, message: String(e.message || e) }); }
};

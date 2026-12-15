// Shared helpers for the email endpoints: who is calling (Firebase ID token), and the Gmail sender.
// Vercel env vars: GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_API_KEY. Optional: CODE_SECRET, PORTAL_URL.
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Returns { uid, email, name, verified } for the signed-in user, or null when the token is missing/invalid.
async function whoIs(req) {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token || !process.env.FIREBASE_API_KEY) return null;
  const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + process.env.FIREBASE_API_KEY, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token })
  });
  const j = await r.json().catch(() => ({}));
  const u = j.users && j.users[0];
  if (!u || !u.email) return null;
  return { uid: u.localId, email: u.email, name: u.displayName || '', verified: !!u.emailVerified };
}

function transport() {
  const nodemailer = require('nodemailer');
  // Google shows app passwords as "abcd efgh ijkl mnop"; the spaces are not part of it.
  const pass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
  return nodemailer.createTransport({ service: 'gmail', auth: { user: String(process.env.GMAIL_USER || '').trim(), pass } });
}

// The brand in every email is fixed to PrepHub (the APP_NAME env var on Vercel is deliberately ignored,
// so an old value there can never show another name in welcome / result / code emails).
const appName = () => 'PrepHub';
const siteUrl = () => String(process.env.PORTAL_URL || '').replace(/\/$/, '');

// Turns a nodemailer/Gmail failure into something you can act on.
function mailHint(e) {
  console.error('[mail]', String((e && e.message) || e));   // the real reason stays in the server logs
  return 'We could not send the email right now. Please try again in a few minutes.';
}

module.exports = { esc, whoIs, transport, appName, siteUrl, mailHint };

// Shared helpers for the email endpoints: who is calling (Firebase ID token), and the Gmail sender.
// Vercel env vars: GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_API_KEY. Optional: CODE_SECRET, APP_NAME, PORTAL_URL.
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

const appName = () => process.env.APP_NAME || 'JambPlug';
const siteUrl = () => String(process.env.PORTAL_URL || '').replace(/\/$/, '');

// Turns a nodemailer/Gmail failure into something you can act on.
function mailHint(e) {
  const m = String((e && e.message) || e);
  if (/Invalid login|535|Username and Password not accepted/i.test(m)) return 'Gmail refused the login. GMAIL_USER must be the full Gmail address and GMAIL_APP_PASSWORD must be a 16-letter Google App Password (2-Step Verification must be on), not your normal password.';
  if (/Missing credentials|No auth|EAUTH/i.test(m)) return 'GMAIL_USER or GMAIL_APP_PASSWORD is missing in Vercel. Add them, then redeploy.';
  return m;
}

module.exports = { esc, whoIs, transport, appName, siteUrl, mailHint };

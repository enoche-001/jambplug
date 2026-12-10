// POST /api/welcome   Header: Authorization: Bearer <Firebase ID token of the new user>
// Emails a welcome message to the email of that signed-in user only.
// GET shows setup status. GET /api/welcome?check=1 also tests the Gmail login (no email is sent).
// Vercel env vars: GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_API_KEY, optional APP_NAME, PORTAL_URL.
const cors = require('./_cors');
const { esc, whoIs, transport, appName, siteUrl, mailHint } = require('./_mail');
module.exports = async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') {
    const out = { ok: true, service: 'welcome', gmailUserSet: !!process.env.GMAIL_USER, gmailAppPasswordSet: !!process.env.GMAIL_APP_PASSWORD, firebaseApiKeySet: !!process.env.FIREBASE_API_KEY, portalUrlSet: !!process.env.PORTAL_URL };
    if (req.query && req.query.check) {
      try { await transport().verify(); out.gmailLogin = 'ok'; } catch (e) { out.ok = false; out.gmailLogin = mailHint(e); }
    }
    return res.status(200).json(out);
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, message: 'Method not allowed' });
  try {
    const u = await whoIs(req);
    if (!u) return res.status(401).json({ ok: false, message: 'Invalid or missing token (is FIREBASE_API_KEY set in Vercel?)' });
    const app = appName(), site = siteUrl(), name = u.name || 'there';
    await transport().sendMail({
      from: `"${app}" <${process.env.GMAIL_USER}>`, to: u.email, subject: `Welcome to ${app}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1a3a6b">
        <h2>Welcome to ${esc(app)}, ${esc(name)} 🎉</h2>
        <p>Your account is ready. Sign in, choose your class and start practising.</p>
        ${site ? `<p><a href="${esc(site)}" style="background:#1a3a6b;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">Open ${esc(app)}</a></p>` : ''}
        <p style="color:#6b7fa3;font-size:13px">If you didn't create this account, you can ignore this email.</p></div>`
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('welcome failed:', e);
    return res.status(500).json({ ok: false, message: mailHint(e) });
  }
};

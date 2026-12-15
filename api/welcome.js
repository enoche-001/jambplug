// POST /api/welcome   Header: Authorization: Bearer <Firebase ID token of the new user>
// Emails a welcome message to the email of that signed-in user only.
// GET shows setup status. GET /api/welcome?check=1 also tests the Gmail login (no email is sent).
// Vercel env vars: GMAIL_USER, GMAIL_APP_PASSWORD, FIREBASE_API_KEY, optional PORTAL_URL.
const cors = require('./_cors');
const { esc, whoIs, transport, appName, siteUrl, mailHint } = require('./_mail');
const { layout, para } = require('./_template');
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
    if (!u) return res.status(401).json({ ok: false, message: 'Please sign in again.' });
    const app = appName(), site = siteUrl(), name = u.name || 'there';
    await transport().sendMail({
      from: `"${app}" <${process.env.GMAIL_USER}>`, to: u.email, subject: `Welcome to ${app}`,
      html: layout({
        preheader: 'Your account is ready. Sign in and start practising.',
        title: `Welcome to ${esc(app)}, ${esc(name)} 🎉`,
        html: para('Your account is ready. Sign in, choose your class and start practising JAMB and WAEC questions.') + para('Take quick tests, track your progress and climb the leaderboard. Every attempt makes you better.'),
        cta: { label: `Open ${app}`, url: site || 'https://prephub.com.ng' },
        note: "If you didn't create this account, you can ignore this email."
      })
    });
    return res.status(200).json({ ok: true });
  } catch (e) {
    console.error('welcome failed:', e);
    return res.status(500).json({ ok: false, message: mailHint(e) });
  }
};

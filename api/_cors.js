// Shared CORS for the API. The website lives on GitHub Pages and this server on Vercel, so the browser needs permission.
// Always allowed: the GitHub Pages site and the Vercel site. Add more with the ALLOWED_ORIGIN env var (comma or space separated).
const DEFAULTS = ['https://www.prephub.com.ng', 'https://prephub.com.ng', 'https://noche-001.github.io', 'https://jambplug.vercel.app'];
function origins() {
  const list = DEFAULTS.slice();
  String(process.env.ALLOWED_ORIGIN || '').split(/[\s,]+/).forEach((x) => { if (x && x !== '*') { try { const o = new URL(x).origin; if (!list.includes(o)) list.push(o); } catch (e) {} } });
  return list;
}
module.exports = function cors(req, res, headers) {
  const list = origins(), o = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', o && list.includes(o) ? o : list[0]);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', headers || 'Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Vary', 'Origin');
};

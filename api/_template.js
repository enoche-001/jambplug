// PrepHub email design: one branded layout shared by every email (verification code, welcome, result).
// Table layout + inline styles so it looks right in Gmail, Outlook and phone mail apps.
// The logo is the app icon served from your site (PORTAL_URL, or https://prephub.com.ng when that is not set).
const { esc, appName, siteUrl } = require('./_mail');

const C = { blue: '#2f6bed', blueDark: '#2459d4', ink: '#0f1b33', muted: '#58698a', bg: '#f0f5fe', line: '#e1e9f7', soft: '#eef3fc', ok: '#12805c', okBg: '#e8f7f1', err: '#d13a47', errBg: '#fdeef0' };
const FONT = "'DM Sans','Segoe UI',Helvetica,Arial,sans-serif";
const base = () => siteUrl() || 'https://prephub.com.ng';

function button(label, url) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:22px 0 4px"><tr><td style="background:${C.blue};border-radius:12px">
    <a href="${esc(url)}" style="display:inline-block;padding:14px 26px;font-family:${FONT};font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:12px">${esc(label)}</a></td></tr></table>`;
}

// opts: { preheader, title, html (body, already safe), cta: {label,url}, note }
function layout(o) {
  const app = appName(), b = base();
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(o.title || app)}</title>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700;800&display=swap" rel="stylesheet">
</head><body style="margin:0;padding:0;background:${C.bg};font-family:${FONT};color:${C.ink}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.bg}">${esc(o.preheader || '')}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${C.line};border-radius:20px;overflow:hidden">
    <tr><td style="background:${C.blue};padding:22px 26px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td style="padding-right:12px"><div style="background:#ffffff;padding:3px;border-radius:15px"><img src="${esc(b)}/icon-192.png" width="44" height="44" alt="${esc(app)}" style="display:block;border:0;border-radius:12px"></div></td>
        <td style="font-family:${FONT};font-size:22px;font-weight:800;color:#ffffff;letter-spacing:.2px">${esc(app)}</td>
      </tr></table></td></tr>
    <tr><td style="padding:28px 26px 8px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.ink}">
      <h1 style="margin:0 0 12px;font-family:${FONT};font-size:22px;line-height:1.3;font-weight:800;color:${C.ink}">${o.title}</h1>
      ${o.html}
      ${o.cta ? button(o.cta.label, o.cta.url) : ''}
    </td></tr>
    <tr><td style="padding:14px 26px 26px;font-family:${FONT};font-size:13px;line-height:1.5;color:${C.muted}">${o.note ? esc(o.note) : ''}</td></tr>
    <tr><td style="background:${C.soft};padding:16px 26px;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.muted};text-align:center;border-top:1px solid ${C.line}">
      ${esc(app)} &middot; JAMB &amp; WAEC practice made simple${b ? `<br><a href="${esc(b)}" style="color:${C.blue};text-decoration:none">${esc(b.replace(/^https?:\/\//, ''))}</a>` : ''}</td></tr>
  </table></td></tr></table></body></html>`;
}

const para = (t) => `<p style="margin:0 0 14px">${t}</p>`;

function codeBox(code) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:6px 0 16px"><tr><td align="center" style="background:${C.soft};border:1px dashed ${C.blue};border-radius:14px;padding:18px 10px">
    <span style="font-family:'DM Sans','Courier New',monospace;font-size:36px;font-weight:800;letter-spacing:10px;color:${C.blue};padding-left:10px">${esc(code)}</span></td></tr></table>`;
}

// rows: [[label, valueHtml], ...]
function rows(list) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:6px 0 10px;border:1px solid ${C.line};border-radius:14px;border-collapse:separate">` +
    list.map((r, i) => `<tr><td style="padding:12px 16px;font-size:14px;color:${C.muted};${i ? `border-top:1px solid ${C.line};` : ''}">${r[0]}</td><td align="right" style="padding:12px 16px;font-size:15px;font-weight:700;color:${C.ink};${i ? `border-top:1px solid ${C.line};` : ''}">${r[1]}</td></tr>`).join('') + '</table>';
}

function scoreBadge(pct) {
  const pass = pct >= 50, col = pass ? C.ok : C.err, bg = pass ? C.okBg : C.errBg;
  return `<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:6px 0 14px"><tr><td align="center" style="background:${bg};border-radius:16px;padding:18px 10px">
    <div style="font-family:${FONT};font-size:44px;line-height:1;font-weight:800;color:${col}">${pct}%</div>
    <div style="font-family:${FONT};font-size:13px;font-weight:700;color:${col};margin-top:6px">${pass ? 'Great work, you passed!' : 'Keep going, you will get there'}</div></td></tr></table>`;
}

module.exports = { layout, para, codeBox, rows, scoreBadge, C };

/* "Update available" toast. When you push new files to GitHub, every open or installed copy notices within a few minutes
   (or as soon as the app is opened again) and shows a toast the student cannot dismiss: the only button is "Update now".
   How it knows: it remembers the ETag / Last-Modified of the app files when the page loads and checks them again later. */
const FILES = ["home.html", "exam.html", "app.js", "chat.js", "portal.css", "engage.js", "challenges.js", "comp.js", "study.js", "emoji.js", "richtext.js", "theme.js", "sw.js"];
const sig = async () => {
  const parts = await Promise.all(FILES.map((f) => fetch(f + "?chk=" + Date.now(), { method: "HEAD", cache: "no-store" }).then((r) => (r.ok ? r.headers.get("etag") || r.headers.get("last-modified") || r.headers.get("content-length") || "ok" : "x")).catch(() => "?")));
  return parts.includes("?") ? null : parts.join("|");    // null = offline or failed: say nothing
};
export function watchUpdates({ busy } = {}) {
  let base = null, shown = false;
  const css = document.createElement("style");
  css.textContent = `.upd{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:9999;max-width:460px;margin:0 auto;display:flex;align-items:center;gap:12px;padding:12px 12px 12px 14px;border-radius:18px;background:color-mix(in srgb,var(--surface,#fff) 88%,transparent);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border:1px solid color-mix(in srgb,#f5b942 70%,transparent);box-shadow:0 12px 32px rgba(0,0,0,.28);color:var(--text,#111);animation:updin .35s cubic-bezier(.2,.8,.2,1)}
.upd-ic{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;flex:none;background:linear-gradient(135deg,#f5b942,#e8962b);color:#3b2a05}.upd-ic svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
.upd-t{flex:1;min-width:0}.upd-t b{display:block;font-size:.9rem}.upd-t small{display:block;font-size:.76rem;color:var(--muted,#667);line-height:1.35;margin-top:1px}
.upd button{flex:none;border:0;cursor:pointer;font:800 .82rem 'DM Sans',system-ui,sans-serif;padding:11px 16px;border-radius:12px;background:linear-gradient(135deg,#f5b942,#e8962b);color:#3b2a05;white-space:nowrap}
@keyframes updin{from{transform:translateY(24px);opacity:0}}`;
  document.head.appendChild(css);
  const show = () => {
    if (shown) return; shown = true; const wait = busy && busy();
    const el = document.createElement("div"); el.className = "upd"; el.setAttribute("role", "alert"); el.id = "upd";
    el.innerHTML = `<span class="upd-ic"><svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/></svg></span><div class="upd-t"><b>Update available</b><small>${wait ? "Finish your exam first. The update installs after you submit." : "A new version is ready. Please update to keep going."}</small></div>${wait ? "" : "<button type=\"button\">Update now</button>"}`;
    document.body.appendChild(el);
    const go = () => { const b = el.querySelector("button"); if (b) { b.disabled = true; b.textContent = "Updating…"; }
      Promise.resolve(navigator.serviceWorker && navigator.serviceWorker.getRegistration()).then((r) => r && r.update()).catch(() => {})
        .then(() => (window.caches ? caches.keys().then((ks) => Promise.all(ks.map((k) => caches.delete(k)))) : 0)).catch(() => {}).then(() => location.reload()); };
    if (wait) { const t = setInterval(() => { if (!busy()) { clearInterval(t); el.remove(); shown = false; show(); } }, 2000); } else el.querySelector("button").onclick = go;
  };
  const check = async () => { if (shown) return; const s = await sig(); if (!s) return; if (base === null) base = s; else if (s !== base) show(); };
  window.__jpCheckUpdate = check;
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener("message", (e) => { if (e.data && e.data.type === "jp-update") show(); });   // the saved copy is older than the server
  check(); setInterval(check, (document.documentElement.classList.contains("low") ? 15 : 3) * 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("online", check); window.addEventListener("focus", check);
}

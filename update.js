/* Silent updates. No toast, no button, nothing on screen.
   When you push new files to GitHub, every open or installed copy notices within a few minutes (or when the app is opened
   or comes back to the screen), asks the service worker to fetch the whole new set quietly, and swaps it in for the NEXT
   open or page change. The page being used is never reloaded under the student, and nothing is touched during an exam.
   How it knows: it remembers the ETag / Last-Modified of the app files when the page loads and checks them again later. */
const FILES = ["home.html", "exam.html", "app.js", "chat.js", "portal.css", "engage.js", "challenges.js", "comp.js", "study.js", "emoji.js", "richtext.js", "theme.js", "social.js", "select.js", "guard.js", "sw.js"];
const sig = async () => {
  const parts = await Promise.all(FILES.map((f) => fetch(f + "?chk=" + Date.now(), { method: "HEAD", cache: "no-store" }).then((r) => (r.ok ? r.headers.get("etag") || r.headers.get("last-modified") || r.headers.get("content-length") || "ok" : "x")).catch(() => "?")));
  return parts.includes("?") ? null : parts.join("|");    // null = offline or failed: do nothing
};
const refresh = () => Promise.resolve(navigator.serviceWorker && navigator.serviceWorker.getRegistration()).then((r) => {
  if (!r) return;
  r.update().catch(() => {});
  if (navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage({ type: "jp-refresh" });
}).catch(() => {});
export function watchUpdates({ busy } = {}) {
  let base = null, pending = false;
  const run = () => { if (busy && busy()) { pending = true; return; } pending = false; refresh(); };
  const check = async () => {
    if (pending) return run();                      // a change was seen during an exam: install it once the exam is over
    const s = await sig(); if (!s) return;
    if (base === null) base = s; else if (s !== base) { base = s; run(); }
  };
  window.__jpCheckUpdate = check;
  check(); setInterval(check, (document.documentElement.classList.contains("low") ? 15 : 3) * 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("online", check); window.addEventListener("focus", check);
}

// Opens fast, but always prefers the newest files so pages and styles never get out of step.
// Network first (3.5 s), then the saved copy. Raise V to drop every phone's old copy.
const V = "jp-v33";
const FILES = ["./", "index.html", "verify.html", "home.html", "exam.html", "portal.css", "theme.js", "app.js", "richtext.js", "chat.js", "emoji.js", "engage.js", "challenges.js", "comp.js", "study.js", "update.js", "share.js", "firebase-config.js", "manifest.webmanifest", "icon-192.png", "icon-maskable-512.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  e.respondWith(new Promise((res) => {
    let done = false; const give = (x) => { if (!done) { done = true; res(x); } };
    const t = setTimeout(() => caches.match(r).then((h) => h && give(h)), 3500);
    fetch(r, { cache: "no-cache" }).then((n) => { clearTimeout(t); if (n.ok) { const cp = n.clone(); caches.open(V).then((c) => c.put(r, cp)); } give(n); })
      .catch(() => { clearTimeout(t); caches.match(r).then((h) => give(h || Response.error())); });
  }));
});

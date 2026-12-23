// PrepHub service worker.
// First visit: the whole app (pages, styles, scripts, icons) is saved on the phone.
// Every visit after that opens from the saved copy at once (no waiting on the network), and the newest files
// are fetched quietly in the background so the NEXT open has them. Updates are always silent: no toast, no button.
// Raise V whenever you publish a new version so every phone drops its old copy.
const V = "jp-v66";
const FILES = ["./", "index.html", "login.html", "landing-bg.webp", "sitemap.html", "assets/exam-jamb.svg", "assets/exam-waec.svg", "assets/exam-neco.svg", "home.html", "privacy.html", "terms.html", "exam.html", "learn.html", "portal.css", "theme.js", "app.js", "richtext.js", "examtools.js", "tutools.js", "learn.js", "chat.js", "emoji.js", "engage.js", "challenges.js", "comp.js", "study.js", "update.js", "store.js", "overview.js", "404.html", "offline.html", "error.html", "share.js", "social.js", "official.js", "select.js", "guard.js", "firebase-config.js", "manifest.webmanifest"];
// Big pictures that almost never change: saved once, never re-downloaded on every update, and never allowed to slow the first open.
const HEAVY = ["icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "emoji-a.svg", "emoji-b.svg", "emoji-c.svg"];
const abs = (f) => keyOf(new URL(f, self.registration.scope));
const FB = ["app", "auth", "firestore"].map((m) => "https://www.gstatic.com/firebasejs/10.12.0/firebase-" + m + ".js");

// One saved copy per page, whatever its ?tab=... or ?ch=... part is.
// Pages are saved WITHOUT .html (home, exam, login, ...) so /home and a stale /home.html link share one saved copy, and no redirect is ever involved.
const keyOf = (u) => new URL(u.origin + u.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, ""));

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => Promise.all([
    ...FILES.map((f) => fetch(f, { cache: "reload" }).then((r) => r.ok && c.put(abs(f), r)).catch(() => {})),
    ...FB.map((f) => fetch(f).then((r) => r.ok && c.put(f, r)).catch(() => {}))
  ]).then(() => {
    // pictures are saved quietly afterwards (one at a time) so they never compete with the pages and scripts
    e.waitUntil(HEAVY.reduce((p, f) => p.then(() => c.match(abs(f)).then((h) => h || fetch(f).then((r) => r.ok && c.put(abs(f), r)))).catch(() => {}), Promise.resolve()));
  })).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V && x !== "jpdata").map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});

// Fetch the WHOLE new set first, then save it in one go, so a phone never mixes new pages with old scripts.
let refreshing = false;
const refreshAll = () => { if (refreshing) return Promise.resolve(); refreshing = true;
  return Promise.all(FILES.map((f) => fetch(f, { cache: "reload" }).then((r) => (r.ok ? [abs(f), r] : null)).catch(() => null)))
    .then((all) => caches.open(V).then((c) => Promise.all(all.filter(Boolean).map(([k, r]) => c.put(k, r)))))
    .catch(() => {}).then(() => { refreshing = false; }); };
self.addEventListener("message", (e) => { if (e.data && e.data.type === "jp-refresh") e.waitUntil(refreshAll()); });

// Saved copy now. Only PAGES quietly check the server (at most once a minute each); scripts, styles and pictures are served
// straight from the phone with no network call at all, and are renewed together by refreshAll when update.js sees a change.
const lastCheck = {};
const fromSavedThenRefresh = (e, req, key) => caches.open(V).then((c) => c.match(key).then((hit) => {
  const page = req.mode === "navigate";
  if (hit && !page) return hit;                                   // no waiting on the network, no extra download
  if (hit && Date.now() - (lastCheck[key.href] || 0) < 60000) return hit;
  lastCheck[key.href] = Date.now();
  const net = fetch(page ? key.href : req, { cache: "no-cache" }).then((n) => {
    if (n && n.ok) {
      if (hit) { const a = hit.headers.get("etag") || hit.headers.get("last-modified"), b = n.headers.get("etag") || n.headers.get("last-modified"); if (a && b && a !== b) refreshAll(); }
      c.put(key, n.clone());
    }
    return n; }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return net.then((n) => n || (page ? c.match(abs("offline.html")).then((o) => o || Response.error()) : Response.error()));   // no network and no saved copy: the friendly offline page, not the browser's
}));

self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET") return;
  if (u.origin === location.origin) {
    if (u.pathname.startsWith("/api/")) return;
    return e.respondWith(fromSavedThenRefresh(e, r, keyOf(u)));
  }
  // Firebase code is versioned and never changes: keep it forever. Google Fonts: saved copy plus quiet refresh.
  if (u.hostname === "www.gstatic.com" && u.pathname.startsWith("/firebasejs/")) {
    return e.respondWith(caches.open(V).then((c) => c.match(r.url).then((hit) => hit || fetch(r).then((n) => { if (n && n.ok) c.put(r.url, n.clone()); return n; }))));
  }
  if (u.hostname === "fonts.googleapis.com" || u.hostname === "fonts.gstatic.com") {
    return e.respondWith(caches.open(V).then((c) => c.match(r.url).then((hit) => {
      const net = fetch(r).then((n) => { if (n && (n.ok || n.type === "opaque")) c.put(r.url, n.clone()); return n; }).catch(() => hit || Response.error());
      return hit || net;
    })));
  }
});

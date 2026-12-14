// PrepHub service worker.
// First visit: the whole app (pages, styles, scripts, icons) is saved on the phone.
// Every visit after that opens from the saved copy at once (no waiting on the network), and the newest files
// are fetched quietly in the background so the NEXT open has them. Updates are always silent: no toast, no button.
// Raise V whenever you publish a new version so every phone drops its old copy.
const V = "jp-v52";
const FILES = ["./", "index.html", "home.html", "privacy.html", "terms.html", "exam.html", "learn.html", "portal.css", "theme.js", "app.js", "richtext.js", "examtools.js", "tutools.js", "learn.js", "chat.js", "emoji.js", "engage.js", "challenges.js", "comp.js", "study.js", "update.js", "store.js", "share.js", "social.js", "select.js", "guard.js", "firebase-config.js", "manifest.webmanifest", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png", "emoji-a.svg", "emoji-b.svg", "emoji-c.svg"];
const FB = ["app", "auth", "firestore"].map((m) => "https://www.gstatic.com/firebasejs/10.12.0/firebase-" + m + ".js");

// One saved copy per page, whatever its ?tab=... or ?ch=... part is.
const keyOf = (u) => new URL(u.origin + u.pathname);

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(V).then((c) => Promise.all([
    ...FILES.map((f) => fetch(f, { cache: "reload" }).then((r) => r.ok && c.put(keyOf(new URL(f, self.registration.scope)), r)).catch(() => {})),
    ...FB.map((f) => fetch(f).then((r) => r.ok && c.put(f, r)).catch(() => {}))
  ])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V && x !== "jpdata").map((x) => caches.delete(x)))).then(() => self.clients.claim()));
});

// Fetch the WHOLE new set first, then save it in one go, so a phone never mixes new pages with old scripts.
let refreshing = false;
const refreshAll = () => { if (refreshing) return Promise.resolve(); refreshing = true;
  return Promise.all(FILES.map((f) => fetch(f, { cache: "reload" }).then((r) => (r.ok ? [keyOf(new URL(f, self.registration.scope)), r] : null)).catch(() => null)))
    .then((all) => caches.open(V).then((c) => Promise.all(all.filter(Boolean).map(([k, r]) => c.put(k, r)))))
    .catch(() => {}).then(() => { refreshing = false; }); };
self.addEventListener("message", (e) => { if (e.data && e.data.type === "jp-refresh") e.waitUntil(refreshAll()); });

// Saved copy now, fresh copy fetched in the background and saved for next time.
const fromSavedThenRefresh = (e, req, key) => caches.open(V).then((c) => c.match(key).then((hit) => {
  const net = fetch(req.mode === "navigate" ? key.href : req, { cache: "no-cache" }).then((n) => {
    if (n && n.ok) {
      // The saved copy is older than what is now on the server: quietly fetch the whole new set for the next open.
      if (hit) { const a = hit.headers.get("etag") || hit.headers.get("last-modified"), b = n.headers.get("etag") || n.headers.get("last-modified"); if (a && b && a !== b) refreshAll(); }
      c.put(key, n.clone());
    }
    return n; }).catch(() => null);
  if (hit) { e.waitUntil(net); return hit; }
  return net.then((n) => n || Response.error());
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

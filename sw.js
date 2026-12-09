// Keeps the app opening instantly. Raise V when you want every phone to drop its old copy.
const V = "jp-v22";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(["./", "index.html", "home.html", "exam.html", "portal.css", "theme.js", "app.js", "richtext.js", "chat.js", "emoji.js", "emoji-a.svg", "engage.js", "challenges.js", "firebase-config.js", "manifest.webmanifest", "icon-192.png", "icon-maskable-512.png"]).catch(() => {})).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
  e.respondWith(caches.match(r).then((hit) => {
    const net = fetch(r).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(V).then((c) => c.put(r, cp)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});

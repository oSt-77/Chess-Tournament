// Offline support. Change VERSION on every update; the app then offers "Update ready" instead of switching mid-event.
const VERSION = "ct-1.0.3";
const FILES = ["./", "index.html", "css/app.css", "manifest.webmanifest", "firebase-config.js",
  "js/app.js", "js/director.js", "js/views.js", "js/tv.js", "js/engine.js", "js/model.js", "js/sync.js", "js/ui.js", "js/parse.js", "js/failsafe.js",
  "vendor/qrcode.js", "vendor/firebase-app.js", "vendor/firebase-auth.js", "vendor/firebase-database.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];

// cache: "reload" skips the browser's own short-term cache, so an update never installs a stale copy of a file
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  // live data never comes from the cache
  if (/firebaseio\.com|firebasedatabase\.app|googleapis\.com\/identitytoolkit|securetoken/.test(u.host + u.pathname)) return;
  if (u.origin === location.origin) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); if (res.ok) caches.open(VERSION).then(c => c.put(e.request, copy)); return res; })));
  } else if (/fonts\.(googleapis|gstatic)\.com/.test(u.host)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return res; })));
  }
});

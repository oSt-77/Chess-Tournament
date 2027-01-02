// Offline support. Change VERSION on every update; the app then offers "Update ready" instead of switching mid-event.
const VERSION = "ct-1.7.1";
// the photo reader (vendor/ocr, 9 MB) and the PDF reader are saved the first time they are used
const FILES = ["./", "index.html", "board.html", "results.html", "css/app.css", "firebase-config.js", "data/emcee.json", "data/puzzles.json", "data/pieces.json", "vendor/dejavu.json", "vendor/chess-glyphs.woff2",
  ...["app", "director", "views", "tv", "bridge", "core", "engine", "model", "sync", "ui", "parse", "failsafe", "emcee", "look", "sheet", "papers", "pair", "awake", "puzzles"].map(x => `js/${x}.js`),
  "vendor/qrcode.js", "vendor/jspdf.js", "vendor/chess.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js", "vendor/awake.mp4", "tv/index.html", "tv/", "vendor/firebase-app.js", "vendor/firebase-auth.js", "vendor/firebase-database.js",
  "manifest.webmanifest", ...["icons/knight2-180.png", "icons/knight2-192.png", "icons/knight2-512.png", "icons/knight-line.svg", "css/tour.svg", "css/wave1.svg", "css/wave2.svg"]];

// cache: "reload" skips the browser's own short-term cache, so an update never installs a stale copy of a file
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("message", e => { if (e.data === "skip") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.pathname.endsWith("whatsnew.json")) return;
  // live data never comes from the cache
  if (/firebaseio\.com|firebasedatabase\.app|googleapis\.com\/identitytoolkit|securetoken/.test(u.host + u.pathname)) return;
  if (u.origin === location.origin) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); if (res.ok) caches.open(VERSION).then(c => c.put(e.request, copy)); return res; })));
  } else if (/fonts\.(googleapis|gstatic)\.com/.test(u.host)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return res; })));
  }
});

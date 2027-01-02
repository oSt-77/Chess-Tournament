// Offline support. Change VERSION on every update; the app then offers "Update ready" instead of switching mid-event.
const VERSION = "ct-2.0.0";
// the photo reader (vendor/ocr, 9 MB) and the PDF reader are saved the first time they are used
const FILES = ["./", "index.html", "board.html", "results.html", "css/app.css", "firebase-config.js", "data/emcee.json", "data/puzzles.json", "data/pieces.json", "vendor/dejavu.json", "vendor/chess-glyphs.woff2",
  ...["app", "director", "views", "tv", "bridge", "core", "engine", "model", "sync", "ui", "parse", "failsafe", "emcee", "look", "sheet", "papers", "pair", "awake", "puzzles", "tvs", "mainnav", "dictate"].map(x => `js/${x}.js`),
  "vendor/qrcode.js", "vendor/jspdf.js", "vendor/chess.js", "vendor/pdf.min.js", "vendor/pdf.worker.min.js", "tv/index.html", "tv/", "vendor/firebase-app.js", "vendor/firebase-auth.js", "vendor/firebase-database.js",
  // classes and practice; Stockfish (1.8 MB) is saved the first time it's used
  "classes/", "classes/index.html", "classes/classes.css", "classes/link.html", "classes/tv/", "classes/tv/index.html", "classes/tv/tv.js", "classes/data/lessons.bin", ...["chessnut", "rhosgfx", "fantasy", "spatial", "celtic"].map(x => `classes/data/pieces/${x}.json`), "vendor/liberation.json", "classes/data/puzzles.json", ...["app", "board", "extra", "link", "paper", "pieces", "roster", "scan", "school", "store", "tvcode", "demo", "lock"].map(x => `classes/js/${x}.js`),
  "play/", "play/index.html", "play/play.css", "play/data/games.json", "play/data/positions.json", "play/data/book.json", ...["app", "bots", "engine", "review"].map(x => `play/js/${x}.js`),
  "manifest.webmanifest", ...["icons/knight8-180.png", "icons/knight8-192.png", "icons/knight8-512.png", "icons/knight-line.svg", "css/tour.svg", "css/wave1.svg", "css/wave2.svg"]];

// cache: "reload" skips the browser's own short-term cache, so an update never installs a stale copy of a file
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => { tvSwitch(); })));
// nobody can tap "Update now" on a TV: when a TV screen is the only thing open here, switch right away
const tvOnly = async () => { const V = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).filter(c => c.visibilityState !== "hidden" && !/board\.html/.test(c.url)); return V.length > 0 && V.every(c => /[?&]r=tv\b/.test(c.url) || /\/tv\/?(index\.html)?([?#]|$)/.test(c.url)); };
// (asking during the install is ignored by Chrome, so ask just after it)
const tvSwitch = () => { for (const ms of [800, 2500, 6000, 12000, 20000]) setTimeout(() => tvOnly().then(y => { if (y) self.skipWaiting(); }).catch(() => {}), ms); };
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

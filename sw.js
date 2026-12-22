// Offline cache. Bump VERSION when the app files change.
const VERSION = "bc-v8";
const SHELL = ["./", "index.html", "style.css", "app.js", "sphere.js", "manifest.webmanifest", "icons/icon-192.png",
  "fonts/fell.woff2", "fonts/alegreya.woff2", "fonts/alegreya-italic.woff2", "fonts/alegreya-sans-400.woff2", "fonts/alegreya-sans-500.woff2", "fonts/alegreya-sans-700.woff2"];
const DATA = ["data/bible.json", "data/xrefs.bin", "data/bookmatrix.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.concat(DATA))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  })));
});

// Offline cache. Bump VERSION when the app files change.
const VERSION = "bc-v17";
const SHELL = ["./", "index.html", "style.css", "theme.js", "app.js", "search.js", "sphere.js", "manifest.webmanifest", "icons/icon-192.png", "stone/rose-day.webp", "stone/rose-night.webp", "stone/lancet-day.webp", "stone/lancet-night.webp", "stone/arcade-day.webp", "stone/arcade-night.webp",
  "stone/cornice-day.webp", "stone/cornice-night.webp", "stone/slab-day.webp", "stone/slab-night.webp", "nave/day.webp", "nave/night.webp", "nave/day-tall.webp", "nave/night-tall.webp",
  "fonts/schola-regular.woff2", "fonts/schola-italic.woff2", "fonts/schola-bold.woff2"];
const DATA = ["data/bible.json", "data/links.bin", "data/bookmatrix.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.concat(DATA).map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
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

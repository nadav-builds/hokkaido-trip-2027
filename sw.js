// Offline support: after one online visit the guide works without signal (handy on Shiretoko Pass).
const CACHE = "hokkaido-v2.0.1";
const SHELL = ["./", "index.html", "assets/style.css", "assets/app.js", "data/trip.json", "versions.json", "manifest.webmanifest",
  "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const isTile = url.hostname.endsWith("tile.openstreetmap.org");
  // network-first for our own files (so new versions show up), cache-first for map tiles
  e.respondWith((isTile ? caches.match(e.request).then((r) => r || fetchAndCache(e.request)) : fetchAndCache(e.request).catch(() => caches.match(e.request, { ignoreSearch: true }))));
});
function fetchAndCache(req) {
  return fetch(req).then((res) => { if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; });
}

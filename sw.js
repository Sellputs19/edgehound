// EdgeHound service worker: lets the app install and open full screen.
// Always tries the network first so you get the newest version; the saved copy is only a fallback.
// Your sheet data (script.google.com) is never saved here.
const CACHE = "edgehound-v4";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request.mode === "navigate" ? e.request : new Request(e.request, { cache: "no-cache" })).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return r;
    }).catch(() => caches.match(e.request))
  );
});

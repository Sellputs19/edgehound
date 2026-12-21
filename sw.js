// EdgeHound service worker: lets the app install, open full screen, and open with weak or no signal.
// Tries the network first so you get the newest version. If the network is slow (over 4 seconds) or gone,
// it opens the saved copy instead. Your sheet data (script.google.com) is never saved here; the app keeps
// its own last snapshot on the phone.
const CACHE = "edgehound-v5";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png"];
self.addEventListener("install", e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}));
});
// throw away saved copies from older versions of this file
self.addEventListener("activate", e => e.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("edgehound-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  const nav = e.request.mode === "navigate";
  const net = fetch(nav ? e.request : new Request(e.request, { cache: "no-cache" })).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(nav ? "index.html" : e.request, copy)); }
    return r;
  });
  const saved = () => nav ? caches.match("index.html").then(r => r || caches.match(e.request, { ignoreSearch: true })) : caches.match(e.request);
  if (!nav) { e.respondWith(net.catch(saved)); return; }
  // the page itself: give the network 4 seconds, then fall back to the saved copy if there is one
  e.respondWith(new Promise(resolve => {
    let done = false;
    const use = r => { if (!done && r) { done = true; resolve(r); } };
    const t = setTimeout(() => saved().then(use), 4000);
    net.then(r => { clearTimeout(t); if (!done) { done = true; resolve(r); } })
       .catch(() => { clearTimeout(t); saved().then(r => { if (r) use(r); else if (!done) { done = true; resolve(Response.error()); } }); });
  }));
});

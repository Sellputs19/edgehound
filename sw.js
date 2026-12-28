// EdgeHound service worker: lets the app install, open full screen, and open with weak or no signal.
// Tries the network first so you get the newest version. If the network is slow (over 4 seconds) or gone,
// it opens the saved copy instead. Your sheet data (script.google.com) is never saved here; the app keeps
// its own last snapshot on the phone.
// It also shows the scan's phone alerts (Web Push from scan.py push_alerts) and opens EdgeHound on the pick when you tap one.
const CACHE = "edgehound-d32b361f9d";
const SHELL = ["./", "index.html", "eh.js?v=d32b361f9d", "manifest.webmanifest", "icons/icon-192.png", "icons/hound-192.png", "icons/badge-96.png"];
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
  // the page too asks GitHub whether it changed (cache: "no-cache"), so an update shows on the next open instead of up to
  // 10 minutes later from the browser's own copy (Dec 28 2026: the SGP boost option didn't show on the tablet right after it went live)
  const net = fetch(nav ? new Request(u.href, { cache: "no-cache", credentials: "same-origin" }) : new Request(e.request, { cache: "no-cache" })).then(r => {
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

// ---- phone alerts: one notification per new pick, sent by the scan (scan.py push_alerts) ----
function sameSite(url) {
  try { const u = new URL(url || "", self.registration.scope); if (u.origin === self.location.origin && u.href.startsWith(self.registration.scope)) return u.href; } catch (e) {}
  return self.registration.scope;
}
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { try { d = { body: e.data.text() }; } catch (y) { d = {}; } }
  e.waitUntil(self.registration.showNotification(String(d.title || "New sharp pick").slice(0, 120), {
    body: String(d.body || "Open EdgeHound to see it.").slice(0, 600),
    tag: String(d.tag || "eh-pick").slice(0, 120),
    icon: "icons/icon-192.png",
    badge: "icons/badge-96.png",
    timestamp: Date.now(),
    data: { url: sameSite(d.url) }
  }));
});
// a tap opens EdgeHound on that pick: an open EdgeHound window moves to it, otherwise the app opens there
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = sameSite((e.notification.data || {}).url);
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const w = list.find(c => c.url.startsWith(self.registration.scope));
    if (w) { w.postMessage({ eh: "pick", url }); return w.focus().catch(() => clients.openWindow(url)); }
    return clients.openWindow(url);
  }));
});

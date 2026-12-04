/* Window Cleaning (phone) — offline helper ("service worker").
   It keeps a copy of the app's own files on the phone so the app opens with no signal.
   It only ever stores and fetches the app's files. Your round is never sent anywhere:
   it lives in the phone's storage, which this file doesn't touch. */
const CACHE = 'wc-phone-1.19.0';   // change this whenever the app's files change
const FILES = ['./', './manifest.webmanifest', './icon-180.png', './icon-512.png'];

// First visit (or a new version): save the app's files. "reload" makes sure they come fresh from the
// web address, not from a copy the phone kept earlier (GitHub lets phones keep copies for 10 minutes).
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
// A new version took over: delete the old saved copy.
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Safari won't show a page that a service worker got through a redirect (the web host sends
// /index.html on to /). This hands back the same page as a plain response instead.
async function plain(res) {
  if (!res || !res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}
// Opening the app: use the saved copy straight away (works offline). If there's signal,
// quietly check for a newer version of the app's files for next time.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const saved = await cache.match(req, { ignoreSearch: true });
    const fresh = fetch(req, { cache: 'no-cache' }).then(async res => { if (res.ok && !res.redirected) cache.put(req, res.clone()); return res; }).catch(() => null);
    if (saved) { e.waitUntil(fresh); return plain(saved); }
    return plain(await fresh) || new Response('Offline', { status: 503 });
  }));
});

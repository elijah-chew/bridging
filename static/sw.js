const CACHE = 'bridging-today-v9';
const PRECACHE = ['/today', '/today/', '/manifest.webmanifest', '/icons/pwa/icon-192.png', '/icons/pwa/icon-512.png', '/brand/wordmark.png', '/brand/brix.png'];

function isTodayAsset(url) {
  return url.origin === self.location.origin && PRECACHE.indexOf(url.pathname) !== -1;
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!isTodayAsset(url)) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

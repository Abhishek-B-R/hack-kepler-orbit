/* Bahi offline cache. Generated at build time by vite.config.ts from this template. */
const CACHE = '__CACHE__';
const ASSETS = __ASSETS__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('bahi-') && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // Network first so a new release shows up; the cached shell when offline.
    // '/' and not '/index.html': the host redirects /index.html to /, and a cached redirect fails a navigation.
    event.respondWith(
      fetch(request).catch(() => caches.open(CACHE).then((cache) => cache.match('/', { ignoreVary: true })).then((cached) => cached || Response.error())),
    );
    return;
  }

  // ignoreVary: module scripts send an Origin header, so a server's "Vary: Origin"
  // would otherwise stop the cached copy (fetched without one) from matching.
  event.respondWith(caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request)));
});

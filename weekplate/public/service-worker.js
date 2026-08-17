// Same hand-rolled pattern as the root site's service-worker.js, adapted
// for a server-backed Next.js app rather than a pure static site:
//   - the app shell (page routes, manifest, icons) is precached on install
//   - any other same-origin GET (Next's hashed /_next/static/* chunks,
//     fonts, etc.) is cached the first time it's fetched, then served
//     stale-while-revalidate so the app still opens offline after one visit
//   - /api/* and any non-GET request are NEVER intercepted — that's live,
//     personalized data (meal plans, LLM calls) that must always hit the
//     network, and POST/PATCH/DELETE aren't meaningfully cacheable anyway
//
// Bump CACHE_NAME on any release you want clients to pick up immediately
// (same convention as the root app's helloworld-apps-vN).
const CACHE_NAME = 'weekplate-v1';
const APP_SHELL_URLS = [
  '/',
  '/setup',
  '/plan',
  '/shopping-list',
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-512-maskable.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_URLS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  const isApi = url.pathname.startsWith('/api/');
  const isSameOrigin = url.origin === self.location.origin;
  if (request.method !== 'GET' || isApi || !isSameOrigin) {
    return; // let the browser handle it untouched
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      // Serve the cached copy instantly if we have one (and offline-first),
      // while still refreshing it from the network in the background.
      return cached || networkFetch;
    })
  );
});

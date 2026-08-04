const CACHE_NAME = 'helloworld-apps-v17';
const CACHED_URLS = [
  './index.html',
  './HelloWorld.html',
  './multiply.html',
  './trip-planner.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './css/base.css',
  './css/index.css',
  './css/multiply.css',
  './css/hello-world.css',
  './css/trip-planner.css',
  './js/register-sw.js',
  './js/pages/multiply.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CACHED_URLS))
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
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});

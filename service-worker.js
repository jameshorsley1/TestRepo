const CACHE_NAME = 'helloworld-apps-v23';
const CACHED_URLS = [
  './index.html',
  './HelloWorld.html',
  './multiply.html',
  './trip-planner.html',
  './weekplate.html',
  './bowel-log.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './css/base.css',
  './css/index.css',
  './css/multiply.css',
  './css/hello-world.css',
  './css/trip-planner.css',
  './css/weekplate.css',
  './css/bowel-log.css',
  './js/register-sw.js',
  './js/pages/multiply.js',
  './js/trip-planner/state.js',
  './js/trip-planner/utils.js',
  './js/trip-planner/overpass.js',
  './js/trip-planner/map.js',
  './js/trip-planner/routing.js',
  './js/trip-planner/elevation.js',
  './js/trip-planner/accommodation.js',
  './js/trip-planner/rendering.js',
  './js/trip-planner/waypoints.js',
  './js/trip-planner/transit.js',
  './js/trip-planner/storage.js',
  './js/trip-planner/planning.js',
  './js/trip-planner/main.js',
  './js/weekplate/utils.js',
  './js/weekplate/state.js',
  './js/weekplate/units.js',
  './js/weekplate/normalizeName.js',
  './js/weekplate/leftoverParse.js',
  './js/weekplate/consolidate.js',
  './js/weekplate/deepLinks.js',
  './js/weekplate/recipes.js',
  './js/weekplate/generator.js',
  './js/weekplate/render.js',
  './js/weekplate/main.js',
  './js/bowel-log/utils.js',
  './js/bowel-log/state.js',
  './js/bowel-log/correlate.js',
  './js/bowel-log/render.js',
  './js/bowel-log/main.js',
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

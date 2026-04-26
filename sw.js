var CACHE_NAME = 'spk-calc-v1';
var ASSETS_TO_CACHE = [
  './calculator.html',
  './app.js',
  './style.css',
  './manifest.json',
  './img/icon-spk.PNG',
  './methods/saw.js',
  './methods/wp.js',
  './methods/ahp.js',
  './methods/topsis.js',
  './methods/moora.js',
  './methods/vikor.js',
  './methods/promethee.js',
  './methods/electre.js',
  './methods/waspas.js',
  './methods/smart.js'
];

// Install: cache all assets
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(ASSETS_TO_CACHE);
    })
  );
  self.skipWaiting();
});

// Activate: clean old caches
self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(key) {
          return key !== CACHE_NAME;
        }).map(function(key) {
          return caches.delete(key);
        })
      );
    })
  );
  self.clients.claim();
});

// Fetch: cache-first strategy
self.addEventListener('fetch', function(event) {
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      return cached || fetch(event.request).then(function(response) {
        // Cache new successful GET requests
        if (event.request.method === 'GET' && response.status === 200) {
          var responseClone = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      });
    }).catch(function() {
      // Offline fallback for navigation
      if (event.request.mode === 'navigate') {
        return caches.match('./calculator.html');
      }
    })
  );
});

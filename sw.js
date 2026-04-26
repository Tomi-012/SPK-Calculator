var CACHE_NAME = 'spk-calc-v2';
var ASSETS_TO_CACHE = [
  './',
  './index.html',
  './calculator.html',
  './app.js',
  './style.css',
  './manifest.json',
  './pwa.js',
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

// Activate: clean old caches immediately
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
    }).then(function() {
      return self.clients.claim();
    })
  );
});

// Fetch: network-first for HTML, cache-first for assets
self.addEventListener('fetch', function(event) {
  var url = new URL(event.request.url);

  // Skip non-http(s) requests (chrome-extension://, etc.)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }

  // Skip cross-origin requests (fonts, etc.)
  if (url.origin !== self.location.origin) {
    return;
  }

  // HTML pages: network-first (always get latest version)
  var isHTML = event.request.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname === '/' || url.pathname === './';

  if (isHTML) {
    event.respondWith(
      fetch(event.request).then(function(response) {
        // Cache the fresh copy
        var responseClone = response.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, responseClone);
        });
        return response;
      }).catch(function() {
        // Offline: serve cached HTML
        return caches.match(event.request).then(function(cached) {
          return cached || caches.match('./index.html');
        });
      })
    );
    return;
  }

  // Static assets: cache-first (fast + offline)
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) return cached;
      return fetch(event.request).then(function(response) {
        if (event.request.method === 'GET' && response.status === 200) {
          var responseClone = response.clone();
          caches.open(CACHE_NAME).then(function(cache) {
            cache.put(event.request, responseClone);
          });
        }
        return response;
      });
    })
  );
});

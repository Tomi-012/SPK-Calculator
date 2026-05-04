var CACHE_NAME = 'spk-calc-v6';

// Only pre-cache static assets that rarely change
// HTML and JS files are fetched from network first (see fetch handler)
var STATIC_ASSETS = [
  './style.css',
  './chat-style.css',
  './chat-ai.js',
  './pwa.js',
  './manifest.json',
  './img/icon-spk.PNG'
];

// Install: cache only truly static assets
self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(STATIC_ASSETS).catch(function(err) {
        console.warn('Some static assets failed to cache:', err);
      });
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

// Fetch strategy:
// - HTML + JS: Network-first (always get latest version, critical for updates)
// - Other assets (CSS, images): Cache-first (fast + offline)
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

  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  var isHTML = event.request.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname === '/' || url.pathname === './';

  var isJS = url.pathname.endsWith('.js');

  var isCSS = url.pathname.endsWith('.css');

  // HTML, JS, and CSS: network-first (always get latest version)
  if (isHTML || isJS || isCSS) {
    event.respondWith(
      fetch(event.request).then(function(response) {
        // Cache the fresh copy
        var responseClone = response.clone();
        caches.open(CACHE_NAME).then(function(cache) {
          cache.put(event.request, responseClone);
        });
        return response;
      }).catch(function() {
        // Offline: serve cached version
        return caches.match(event.request).then(function(cached) {
          return cached || (isHTML ? caches.match('./index.html') : new Response('', { status: 404 }));
        });
      })
    );
    return;
  }

  // Static assets (CSS, images, manifest): cache-first (fast + offline)
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) return cached;
      return fetch(event.request).then(function(response) {
        if (response.status === 200) {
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

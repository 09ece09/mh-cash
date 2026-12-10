const CACHE_NAME = 'mh-cash-pwa-v25';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './styles.css?v=25',
  './app.js?v=25',
  './bill-generator.js?v=25',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon.svg'
];

// Install: cache core static assets
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
  );
  self.skipWaiting();
});

// Activate: clean up all old caches immediately
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('mh-cash-') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Fetch: network-only for API/catalog, network-first for HTML/JS/CSS/manifest, cache-first for icons
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Never cache API / token sync or external product catalog requests
  if (url.hostname.includes('api.github.com') || url.pathname.includes('/chocolate-shop/') || url.pathname.includes('/mh-chocolate-shop/') || request.method !== 'GET') {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;
  const isAppShell =
    request.mode === 'navigate' ||
    (isSameOrigin && /\.(html|js|css|json)$/i.test(url.pathname));

  if (isAppShell) {
    event.respondWith(
      fetch(request, { cache: 'no-cache' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && isSameOrigin) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(request).then((cached) => cached || (request.mode === 'navigate' ? caches.match('./index.html') : undefined))
        )
    );
    return;
  }

  // Cache-first for static images/icons
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      if (cachedResponse) {
        return cachedResponse;
      }
      return fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && isSameOrigin) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);
    })
  );
});

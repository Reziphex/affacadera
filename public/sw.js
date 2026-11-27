'use strict';

const scope = self.registration.scope;
const cachePrefix = 'affacadera-static:' + scope + ':';
const cacheName = cachePrefix + 'v2-vite-pwa';
const indexUrl = new URL('index.html', scope).href;
const staticUrls = [
  indexUrl,
  new URL('manifest.webmanifest', scope).href,
  new URL('assets/icons/pwa/icon-192.png', scope).href,
  new URL('assets/icons/pwa/icon-512.png', scope).href,
  new URL('assets/icons/pwa/icon-512-maskable.png', scope).href,
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(staticUrls.map((file) => new Request(file, { cache: 'reload' })));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith(cachePrefix) && name !== cacheName)
        .map((name) => caches.delete(name)),
    );
    await self.clients.claim();
  })());
});

async function handleNavigation(request) {
  try {
    return await fetch(request);
  } catch {
    const cache = await caches.open(cacheName);
    return (await cache.match(indexUrl)) || Response.error();
  }
}

async function handleStatic(request) {
  const cache = await caches.open(cacheName);
  return (await cache.match(request)) || (await fetch(request));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
  } else if (staticUrls.includes(request.url)) {
    event.respondWith(handleStatic(request));
  }
});

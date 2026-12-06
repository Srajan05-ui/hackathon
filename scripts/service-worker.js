/* global self, caches, fetch, URL */
const cacheName = '__CACHE_NAME__'
const staticFiles = '__STATIC_FILES__'
const offlineRoutes = new Set(['/station', '/map'])

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(staticFiles)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then(names => Promise.all(names
    .filter(name => name.startsWith('mahsr-shell-') && name !== cacheName)
    .map(name => caches.delete(name)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return

  if (request.mode === 'navigate') {
    // A private or credential-bearing navigation cannot reuse the offline app shell.
    const fallback = !url.search && offlineRoutes.has(url.pathname) ? '/index.html' : '/offline.html'
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match(fallback))))
    return
  }
  if (!url.search && staticFiles.includes(url.pathname)) {
    event.respondWith(caches.open(cacheName).then(cache => cache.match(url.pathname)).then(hit => hit || fetch(request)))
  }
})

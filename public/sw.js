// Only cache the public shell. Never cache family data or queue mutations.
const cacheName = 'study-shell-v1'
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(['/', '/book.svg?v=sky', '/study.svg?v=sky'])))
})
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== location.origin ||
      !(url.pathname === '/' || url.pathname === '/book.svg' || url.pathname === '/study.svg' || url.pathname.startsWith('/assets/'))) return
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    try {
      const response = await fetch(event.request)
      if (response.ok) await cache.put(event.request, response.clone())
      return response
    } catch {
      return await cache.match(event.request) || Response.error()
    }
  })())
})

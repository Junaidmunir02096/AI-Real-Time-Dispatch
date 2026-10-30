const STATIC_CACHE = 'dispatchiq-static-v2'
const SAFE_PRECACHE = [
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/dispatchiq-192.png',
  '/icons/dispatchiq-512.png',
  '/icons/dispatchiq-maskable-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(STATIC_CACHE).then((cache) => cache.addAll(SAFE_PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== STATIC_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

const isPrivateTransport = (url) => url.pathname.startsWith('/api/') || url.pathname.startsWith('/socket.io/')
const isSafeStaticAsset = (request, url) => {
  if (url.origin !== self.location.origin || isPrivateTransport(url)) return false
  return (url.pathname.startsWith('/assets/') && ['font', 'image', 'script', 'style'].includes(request.destination))
    || url.pathname.startsWith('/icons/')
    || url.pathname === '/favicon.svg'
    || url.pathname === '/icons.svg'
    || url.pathname === '/manifest.webmanifest'
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin || isPrivateTransport(url)) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('/offline.html')))
    return
  }

  if (!isSafeStaticAsset(request, url)) return
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone()
        void caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy))
      }
      return response
    })),
  )
})

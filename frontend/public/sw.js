// Pages and timetable data come from the network first, so a new deploy or a
// changed timetable shows immediately. The cache is only the offline fallback.
const CACHE_NAME = 'tt-cache-v2'
const PUBLIC_API = ['/api/classes', '/api/timetable/']

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

async function store(key, response) {
  // A missing asset is rewritten to index.html, which must not be cached as a script
  const isHtmlAsset = key instanceof Request && key.url.includes('/assets/') &&
    response.headers.get('content-type')?.includes('text/html')
  if (response.ok && !isHtmlAsset) {
    const cache = await caches.open(CACHE_NAME)
    await cache.put(key, response.clone())
  }
  return response
}

async function networkFirst(request, key = request) {
  try {
    return await store(key, await fetch(request))
  } catch (error) {
    const cached = await caches.match(key)
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(request) {
  return (await caches.match(request)) || store(request, await fetch(request))
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/api/')) {
    // Signed-in data is never cached
    if (PUBLIC_API.some((path) => url.pathname.startsWith(path))) event.respondWith(networkFirst(request))
  } else if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, '/index.html'))
  } else if (url.pathname.startsWith('/assets/')) {
    // File names contain a content hash, so a cached copy is never stale
    event.respondWith(cacheFirst(request))
  }
})

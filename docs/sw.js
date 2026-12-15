// Offline shell: pages are fetched fresh when possible, hashed build files are cached for good.
const PAGES = 'link-repo-pages-v1'
const ASSETS = 'link-repo-assets-v1'
const MAX_ASSETS = 150

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('link-repo-') && key !== PAGES && key !== ASSETS) await caches.delete(key)
      }
      await self.clients.claim()
    })(),
  )
})

async function networkFirst(request) {
  const cache = await caches.open(PAGES)
  try {
    const response = await fetch(request)
    // Shared links open the app as ?url=…; one copy of the page is enough.
    if (response.ok) await cache.put(request.mode === 'navigate' ? request.url.split('?')[0] : request, response.clone())
    return response
  } catch (error) {
    const cached = (await cache.match(request, { ignoreSearch: true })) ?? (request.mode === 'navigate' ? await cache.match(self.registration.scope) : undefined)
    if (cached) return cached
    throw error
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(ASSETS)
  const cached = await cache.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) {
    await cache.put(request, response.clone())
    const keys = await cache.keys()
    await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_ASSETS)).map((key) => cache.delete(key)))
  }
  return response
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const scope = new URL(self.registration.scope)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  const path = url.pathname.slice(scope.pathname.length)
  if (path.startsWith('api/')) return
  event.respondWith(path.startsWith('assets/') ? cacheFirst(request) : networkFirst(request))
})

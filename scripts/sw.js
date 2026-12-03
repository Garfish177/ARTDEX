const version = /* VERSION */
const assets = /* ASSETS */
const scope = self.registration.scope
const prefix = `artdex:${scope}:`
const cacheName = prefix + version
let preparing

function precache(cache) {
  preparing ??= (async () => {
    for (let index = 0; index < assets.length; index += 32) {
      const batch = assets.slice(index, index + 32)
      await cache.addAll(batch.map(path => new Request(new URL(path, scope), { cache: 'reload' })))
    }
  })().finally(() => { preparing = undefined })
  return preparing
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    try {
      await precache(cache)
    } catch (error) {
      await caches.delete(cacheName)
      throw error
    }
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', event => {
  const port = event.ports[0]
  if (event.data !== 'artdex:offline-status' || !port) return
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(cacheName)
      if ((await cache.keys()).length !== assets.length) await precache(cache)
      port.postMessage(true)
    } catch {
      port.postMessage(false)
    }
  })())
})

self.addEventListener('fetch', event => {
  const { request } = event
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  // The relative asset URLs are rooted at the app entry point.
  const url = new URL(request.url)
  const entry = new URL(scope)
  const isEntry = request.mode === 'navigate' &&
    (url.pathname === entry.pathname || url.pathname === new URL('index.html', scope).pathname)
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    // Precached static files have the same body for every request origin.
    // Some hosts send Vary: Origin, while module and precache requests can differ.
    const cached = await cache.match(isEntry ? new URL('index.html', scope) : request, { ignoreVary: true })
    return cached ?? fetch(request)
  })())
})

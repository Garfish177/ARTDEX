const version = /* VERSION */
const assets = /* ASSETS */
const scope = self.registration.scope
const prefix = `artdex:${scope}:`
const cacheName = prefix + version
const legacyCache = prefix + '8e157b8268ac8323'
const cardImages = 'artdex-tcg-images-v1:' + scope
const entryUrl = new URL('index.html', scope)
let previousCache
let preparing

function precache(cache) {
  preparing ??= (async () => {
    for (let index = 0; index < assets.length; index += 32) {
      const batch = assets.slice(index, index + 32)
      await cache.addAll(batch.map(path => new Request(new URL(path, scope), { cache: 'reload' })))
    }
    const html = await (await cache.match(entryUrl))?.text()
    const script = html && /<script type="module"[^>]*src="([^"]+)"/.exec(html)?.[1]
    if (!script || !assets.includes(new URL(script, scope).href.slice(scope.length))) {
      throw new Error('The cached page does not reference this release.')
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
    // The published v1.0 client predates the update prompt. Activate once its
    // replacement is complete, leaving existing pages open until navigation.
    if (self.registration.active && await findPreviousCache() === legacyCache) await self.skipWaiting()
  })())
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    const previous = await getPreviousCache()
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName && key !== previous)
      .map(key => caches.delete(key)))
    await self.clients.claim()
  })())
})

async function findPreviousCache() {
  return (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName).at(-1)
}

function getPreviousCache() {
  previousCache ??= findPreviousCache()
  return previousCache
}

self.addEventListener('message', event => {
  if (event.data === 'artdex:activate-update') {
    event.waitUntil(self.skipWaiting())
    return
  }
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
  const image = new URL(request.url)
  if (request.method === 'GET' && image.origin === 'https://assets.tcgdex.net' &&
      image.pathname.endsWith('/low.webp') && request.mode === 'cors') {
    event.respondWith((async () => {
      const cache = await caches.open(cardImages).catch(() => undefined)
      const cached = await cache?.match(request, { ignoreVary: true }).catch(() => undefined)
      if (cached) return cached
      const response = await fetch(request)
      if (cache && response.ok) {
        try {
          await cache.put(request, response.clone())
          const keys = await cache.keys()
          await Promise.all(keys.slice(0, Math.max(0, keys.length - 300)).map(key => cache.delete(key)))
        } catch { /* Allow the downloaded image to display when caching is unavailable. */ }
      }
      return response
    })())
    return
  }
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  // The relative asset URLs are rooted at the app entry point.
  const url = new URL(request.url)
  const entry = new URL(scope)
  const isEntry = request.mode === 'navigate' &&
    (url.pathname === entry.pathname || url.pathname === entryUrl.pathname)
  event.respondWith((async () => {
    const cache = await caches.open(cacheName)
    // Precached static files have the same body for every request origin.
    // Some hosts send Vary: Origin, while module and precache requests can differ.
    const cached = await cache.match(isEntry ? entryUrl : request, { ignoreVary: true })
    if (cached) return cached
    if (request.url.startsWith(new URL('assets/', scope).href)) {
      const previous = await getPreviousCache()
      if (previous) {
        const oldAsset = await (await caches.open(previous)).match(request, { ignoreVary: true })
        if (oldAsset) return oldAsset
      }
    }
    return fetch(request)
  })())
})

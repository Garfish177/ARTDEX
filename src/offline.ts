export function watchOfflineReady(
  onStatus: (ready: boolean) => void,
  onUpdate: (apply?: () => void) => void,
): () => void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return () => {}

  const workers = navigator.serviceWorker
  const appRoot = new URL(import.meta.env.BASE_URL, document.baseURI)
  const script = new URL('sw.js', appRoot)
  let port: MessagePort | undefined
  let watching = true
  let registration: ServiceWorkerRegistration | undefined
  let installing: ServiceWorker | null = null
  let applying = false
  let lastCheck = 0

  function check() {
    if (!watching) return
    port?.close()
    const controller = workers.controller
    if (!controller || new URL(controller.scriptURL).pathname !== script.pathname) return
    const channel = new MessageChannel()
    port = channel.port1
    channel.port1.onmessage = event => {
      channel.port1.close()
      if (workers.controller === controller) onStatus(event.data === true)
    }
    controller.postMessage('artdex:offline-status', [channel.port2])
  }

  function showUpdate() {
    const waiting = registration?.waiting
    if (!watching) return
    if (applying || !waiting || !workers.controller) {
      onUpdate(undefined)
      return
    }
    onUpdate(() => {
      if (applying || registration?.waiting !== waiting) return
      applying = true
      onUpdate(undefined)
      waiting.postMessage('artdex:activate-update')
    })
  }

  function updateFound() {
    installing?.removeEventListener('statechange', showUpdate)
    installing = registration?.installing ?? null
    installing?.addEventListener('statechange', showUpdate)
    showUpdate()
  }

  function controllerChanged() {
    if (applying) {
      window.location.reload()
      return
    }
    check()
    showUpdate()
  }

  function register() {
    void workers.register(script, { scope: appRoot.href, updateViaCache: 'none' })
      .then(current => {
        if (!watching) return
        if (registration !== current) {
          registration?.removeEventListener('updatefound', updateFound)
          registration = current
          registration.addEventListener('updatefound', updateFound)
        }
        updateFound()
        check()
      })
      .catch(error => console.error('ArtDex çevrimdışı kurulumu başlatılamadı.', error))
  }

  function refresh() {
    check()
    showUpdate()
    if (document.hidden || !navigator.onLine || !registration || Date.now() - lastCheck < 60_000) return
    lastCheck = Date.now()
    void registration.update().catch(() => {})
  }

  workers.addEventListener('controllerchange', controllerChanged)
  window.addEventListener('online', register)
  window.addEventListener('pageshow', refresh)
  document.addEventListener('visibilitychange', refresh)
  register()
  check()

  return () => {
    watching = false
    port?.close()
    registration?.removeEventListener('updatefound', updateFound)
    installing?.removeEventListener('statechange', showUpdate)
    workers.removeEventListener('controllerchange', controllerChanged)
    window.removeEventListener('online', register)
    window.removeEventListener('pageshow', refresh)
    document.removeEventListener('visibilitychange', refresh)
  }
}

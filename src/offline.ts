export function watchOfflineReady(onStatus: (ready: boolean) => void): () => void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return () => {}

  const workers = navigator.serviceWorker
  const appRoot = new URL(import.meta.env.BASE_URL, document.baseURI)
  const script = new URL('sw.js', appRoot)
  let port: MessagePort | undefined
  let watching = true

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

  function register() {
    void workers.register(script, { scope: appRoot.href, updateViaCache: 'none' })
      .then(check)
      .catch(error => console.error('ArtDex çevrimdışı kurulumu başlatılamadı.', error))
  }

  workers.addEventListener('controllerchange', check)
  window.addEventListener('online', register)
  window.addEventListener('pageshow', check)
  register()
  check()

  return () => {
    watching = false
    port?.close()
    workers.removeEventListener('controllerchange', check)
    window.removeEventListener('online', register)
    window.removeEventListener('pageshow', check)
  }
}

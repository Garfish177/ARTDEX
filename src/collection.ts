const key = 'artdex.collection.v1'
export const total = 1025
let persistenceRequested = false

export function requestPersistentStorage() {
  if (persistenceRequested || !navigator.storage?.persist) return
  persistenceRequested = true
  void navigator.storage.persist().catch(() => {})
}

export interface CollectionRepository {
  read(): Promise<number[]>
  setOwned(id: number, owned: boolean): Promise<number[]>
  replace(ids: number[]): Promise<number[]>
  subscribe(listener: () => void): () => void
}

export function parseBackup(value: unknown): number[] {
  if (typeof value !== 'object' || value === null || !('version' in value) ||
      value.version !== 1 || !('owned' in value) || !Array.isArray(value.owned) ||
      !value.owned.every(id => Number.isInteger(id) && id >= 1 && id <= total)) {
    throw new Error('Geçersiz ArtDex yedeği')
  }
  return [...new Set<number>(value.owned)].sort((a, b) => a - b)
}

function readLocal(): number[] {
  const saved = localStorage.getItem(key)
  return saved === null ? [] : parseBackup(JSON.parse(saved))
}

function writeLocal(owned: number[]): number[] {
  const backup = { version: 1, owned }
  const ids = parseBackup(backup)
  localStorage.setItem(key, JSON.stringify({ ...backup, owned: ids }))
  return ids
}

export const collection: CollectionRepository = {
  async read() {
    return readLocal()
  },
  async setOwned(id, owned) {
    const ids = new Set(readLocal())
    if (owned) ids.add(id)
    else ids.delete(id)
    return writeLocal([...ids])
  },
  async replace(ids) {
    return writeLocal(ids)
  },
  subscribe(listener) {
    const sync = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === key || event.key === null)) listener()
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  },
}

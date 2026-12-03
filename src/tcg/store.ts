import { MAX_QUANTITY, type Card, type Entry } from './model'

type PhotoData = { bytes: ArrayBuffer; type: string }
type StoredEntry = Omit<Entry, 'photo'> & { photo?: PhotoData | Blob }
let opening: Promise<IDBDatabase> | undefined

async function photoData(photo: Blob): Promise<PhotoData> {
  // Storing the bytes avoids WebKit's Blob serialization failures in IndexedDB.
  return { bytes: await photo.arrayBuffer(), type: photo.type }
}

async function serialize({ photo, ...entry }: Entry): Promise<StoredEntry> {
  return { ...entry, photo: photo && await photoData(photo) }
}

function deserialize({ photo, ...entry }: StoredEntry): Entry {
  return { ...entry, photo: photo && (photo instanceof Blob ? photo : new Blob([photo.bytes], { type: photo.type })) }
}

function database(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('artdex-tcg', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('cards', { keyPath: 'id' })
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => { db.close(); opening = undefined }
      db.onclose = () => { opening = undefined }
      resolve(db)
    }
  }).catch(error => { opening = undefined; throw error })
  return opening
}

async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, result: (value: T) => void) => void) {
  const db = await database()
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction('cards', mode)
    let result: T
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(new Error('TCG kaydı tamamlanamadı.', { cause: tx.error }))
    try {
      work(tx.objectStore('cards'), value => { result = value })
    } catch (error) {
      tx.abort()
      reject(error)
    }
  })
}

export const tcgStore = {
  list: () => transact<Entry[]>('readonly', (store, result) => {
    const request = store.getAll()
    request.onsuccess = () => result((request.result as StoredEntry[]).map(deserialize))
  }),
  async save(entry: Entry) {
    const serialized = await serialize(entry)
    return transact<Entry>('readwrite', (store, result) => {
      const request = store.get(entry.id)
      request.onsuccess = () => {
        const prior = request.result as StoredEntry | undefined
        const updated = { ...serialized, photo: serialized.photo ?? prior?.photo,
          quantity: Math.min(MAX_QUANTITY, entry.quantity + (prior?.quantity ?? 0)) }
        store.put(updated)
        result(deserialize(updated))
      }
    })
  },
  change: (card: Card, action: 'toggle' | 1 | -1) => transact<Entry>('readwrite', (store, result) => {
    const request = store.get(card.id)
    request.onsuccess = () => {
      const previous = request.result as StoredEntry | undefined
      const current = previous?.quantity ?? 0
      const quantity = action === 'toggle' ? Number(current === 0) :
        Math.max(0, Math.min(MAX_QUANTITY, current + action))
      const updated = { ...card, photo: previous?.photo, quantity }
      if (quantity || updated.source === 'manual') store.put(updated)
      else store.delete(updated.id)
      result(deserialize(updated))
    }
  }),
  async pinPhoto(id: string, photo: Blob) {
    const storedPhoto = await photoData(photo)
    return transact<void>('readwrite', (store, result) => {
      const request = store.get(id)
      request.onsuccess = () => {
        const current = request.result as StoredEntry | undefined
        if (current?.quantity && !current.photo) store.put({ ...current, photo: storedPhoto })
        result()
      }
    })
  },
  async merge(entries: Entry[]) {
    const serialized = await Promise.all(entries.map(serialize))
    return transact<void>('readwrite', (store, result) => {
      for (const entry of serialized) {
        const request = store.get(entry.id)
        request.onsuccess = () => {
          const previous = request.result as StoredEntry | undefined
          store.put(previous ? {
            ...previous, quantity: Math.max(previous.quantity, entry.quantity), photo: previous.photo ?? entry.photo,
          } : entry)
        }
      }
      result()
    })
  },
}

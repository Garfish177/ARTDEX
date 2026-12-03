import { collection, parseBackup } from '../collection'
import { imageUrl, manualLanguages, MAX_QUANTITY, variants, type Entry } from './model'
import { tcgStore } from './store'

const MAX_PHOTO = 1_500_000
export const MAX_BACKUP = 100_000_000
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

function readPhoto(photo: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(photo)
  })
}

export async function normalizePhoto(file: File): Promise<Blob> {
  if (file.size > 20_000_000) throw new Error('Fotoğraf en fazla 20 MB olabilir.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('Fotoğraf okunamadı.')
    const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Fotoğraf işlenemedi.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86))
    if (!blob || blob.size > MAX_PHOTO) throw new Error('Fotoğraf işlenemedi.')
    return blob
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function downloadJson(backup: unknown, filename: string) {
  const file = new File([JSON.stringify(backup, null, 2)], filename, { type: 'application/json' })
  const shareData = { files: [file] }
  const standalone = matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  if (standalone && navigator.share && navigator.canShare?.(shareData)) {
    try {
      await navigator.share(shareData)
      return
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

export async function createTcgBackup(entries: Entry[], combined: boolean) {
  const records = await Promise.all(entries.map(async ({ photo, ...entry }) => ({
    ...entry, photo: entry.source === 'manual' && photo ? await readPhoto(photo) : undefined,
  })))
  const tcg = { type: 'artdex-tcg', version: 1, entries: records }
  if (!combined) return tcg
  return { type: 'artdex-combined', version: 1, artdex: { version: 1, owned: await collection.read() }, tcg }
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Geçersiz yedek.')
  return value as Record<string, unknown>
}

function parseEntry(value: unknown): Entry {
  const raw = object(value)
  const string = (field: string, required = false) => {
    const value = raw[field]
    if (value === undefined && !required) return undefined
    if (typeof value !== 'string' || (required && !value.trim()) || value.length > 500) throw new Error('Geçersiz kart bilgisi.')
    return value
  }
  const id = string('id', true)!
  const source = raw.source
  const language = string('language', true)!
  const quantity = raw.quantity
  const dex = raw.dex
  const setTotal = raw.setTotal
  const variantType = string('variantType')
  const sourceId = string('sourceId')
  const pokemonNames = raw.pokemonNames
  const variantFlags = raw.variantFlags
  if ((source !== 'tcgdex' && source !== 'manual') || (source === 'tcgdex' && !sourceId) ||
      !Object.hasOwn(manualLanguages, language) ||
      typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY ||
      (variantType && !Object.hasOwn(variants, variantType)) ||
      (variantFlags !== undefined && (!Array.isArray(variantFlags) || variantFlags.some(flag => !Object.hasOwn(variants, flag)))) ||
      (pokemonNames !== undefined && (!Array.isArray(pokemonNames) || pokemonNames.some(name => typeof name !== 'string' || name.length > 100))) ||
      (setTotal !== undefined && (typeof setTotal !== 'number' || !Number.isInteger(setTotal) || setTotal <= 0)) ||
      (dex !== undefined && (!Array.isArray(dex) || dex.some(id => !Number.isInteger(id) || id < 1 || id > 1025)))) {
    throw new Error('Geçersiz kart bilgisi.')
  }
  let photo: Blob | undefined
  if (raw.photo !== undefined) {
    const match = typeof raw.photo === 'string' && raw.photo.length < MAX_PHOTO * 1.4 &&
      /^data:([^;]+);base64,([A-Za-z0-9+/=]+)$/.exec(raw.photo)
    if (!match || !imageTypes.includes(match[1])) throw new Error('Geçersiz kart fotoğrafı.')
    const bytes = Uint8Array.from(atob(match[2]), character => character.charCodeAt(0))
    if (bytes.length > MAX_PHOTO) throw new Error('Kart fotoğrafı çok büyük.')
    photo = new Blob([bytes], { type: match[1] })
  }
  return {
    id, source, sourceId, quantity, photo, name: string('name', true)!, number: string('number', true)!,
    setCode: string('setCode') ?? '', setName: string('setName', true)!, setTotal,
    language: language as Entry['language'], languageName: string('languageName'), series: string('series'),
    seriesId: string('seriesId'), dex, pokemonNames, rarity: string('rarity'), variant: string('variant'),
    variantType: variantType as Entry['variantType'], variantFlags,
    image: imageUrl(string('image')),
  }
}

export function readTcgBackup(value: unknown) {
  const root = object(value)
  if (root.version !== 1) throw new Error('Desteklenmeyen yedek sürümü.')
  const owned = root.type === 'artdex-combined' ? parseBackup(root.artdex) : undefined
  const tcg = owned ? object(root.tcg) : root
  if (tcg.type !== 'artdex-tcg' || tcg.version !== 1 || !Array.isArray(tcg.entries) || tcg.entries.length > 50000) {
    throw new Error('Geçerli bir ArtDex TCG veya birleşik yedeği seçin.')
  }
  const entries = tcg.entries.map(parseEntry)
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) throw new Error('Yedekte yinelenen kart var.')
  return { owned, entries }
}

export async function mergeTcgBackup({ entries, owned }: ReturnType<typeof readTcgBackup>) {
  if (owned) await collection.read()
  await tcgStore.merge(entries)
  if (!owned) return
  try {
    return await collection.replace([...new Set([...await collection.read(), ...owned])])
  } catch (cause) {
    throw new Error('TCG yedeği birleştirildi. ArtDex kaydı yazılamadı.', { cause })
  }
}

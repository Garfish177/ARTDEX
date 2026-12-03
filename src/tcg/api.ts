import { cardKey, imageUrl, variants, type Card, type CatalogLanguage, type Variant } from './model'
import pokedex from '../data/pokemon.json'

const endpoint = 'https://api.tcgdex.net/v2/'
const cacheName = 'artdex-tcg-api-v1'
const maxAge = 6 * 60 * 60 * 1000
export const pageSize = 24

interface Named { id: string; name: string }
export interface SetInfo extends Named { cardCount: { total: number } }
interface SetDetail extends SetInfo { serie?: Named; cards?: Brief[] }
export interface Brief extends Named { localId: string | number; image?: string }
interface DetailedVariant {
  variantId?: string
  type: string
  subtype?: string
  size?: string
  stamp?: string[]
  image?: string
}
interface Detail extends Brief {
  rarity?: string
  dexId?: number[]
  set: SetInfo
  variants?: Partial<Record<Variant, boolean>>
  variants_detailed?: DetailedVariant[]
}

export interface CatalogFilters {
  query: string
  series: string
  set: string
  rarity: string
  variant: '' | Variant
}

export async function api<T>(language: CatalogLanguage, path: string, signal?: AbortSignal): Promise<T> {
  const url = endpoint + language + '/' + path
  const cache = await window.caches?.open(cacheName).catch(() => undefined)
  const cached = await cache?.match(url).catch(() => undefined)
  if (cached && (!navigator.onLine || Date.now() - Number(cached.headers.get('x-artdex-saved')) < maxAge)) {
    return cached.json() as Promise<T>
  }
  try {
    if (!navigator.onLine) throw new Error('Bu katalog sorgusu için internet bağlantısı gerekiyor.')
    const response = await fetch(url, { signal, credentials: 'omit' })
    if (!response.ok) {
      if (response.status === 429) throw new Error('Kart kaynağı istek sınırına ulaştı. Biraz sonra yeniden deneyin.')
      throw new Error('Katalog kaynağına ulaşılamadı.')
    }
    const value = await response.json() as T
    if (cache) {
      try {
        await cache.put(url, new Response(JSON.stringify(value), { headers: {
          'Content-Type': 'application/json', 'x-artdex-saved': String(Date.now()),
        } }))
        const keys = await cache.keys()
        await Promise.all(keys.slice(0, Math.max(0, keys.length - 180)).map(key => cache.delete(key)))
      } catch { /* The online result remains usable when the cache is full. */ }
    }
    return value
  } catch (error) {
    if (cached && !signal?.aborted) return cached.json() as Promise<T>
    if (error instanceof TypeError || error instanceof SyntaxError) {
      throw new Error('Katalog kaynağına ulaşılamadı.', { cause: error })
    }
    throw error
  }
}

export async function facets(language: CatalogLanguage, signal: AbortSignal) {
  const [sets, series, rarities] = await Promise.all([
    api<SetInfo[]>(language, 'sets', signal),
    api<Named[]>(language, 'series', signal),
    api<string[]>(language, 'rarities', signal),
  ])
  return { sets, series, rarities }
}

export function seriesSets(language: CatalogLanguage, id: string, signal: AbortSignal) {
  return api<{ sets: SetInfo[] }>(language, 'series/' + encodeURIComponent(id), signal)
}

export function cdnImage(asset?: string) {
  if (!asset) return
  const path = asset.endsWith('.webp') ? asset : asset.replace(/\/$/, '') + '/low.webp'
  return imageUrl(path)
}

export function cardMatches(text: string, name: string, number: string) {
  const term = text.trim().toLowerCase()
  return !term || name.toLowerCase().includes(term) || number.toLowerCase().includes(term.replace(/^#/, ''))
}

export async function searchCards(language: CatalogLanguage, filters: CatalogFilters,
  selectedSets: SetInfo[] | undefined, page: number, signal: AbortSignal) {
  const query = new URLSearchParams({
    'pagination:page': String(page), 'pagination:itemsPerPage': String(pageSize),
  })
  const term = filters.query.trim().replace(/^#\s*/, '')
  const number = /^(?:([a-z]{0,6}-?\d+[a-z]?))(?:\s*\/\s*[a-z]{0,6}-?\d+[a-z]?)?$/i.exec(term)
  if (term) query.set(number ? 'localId' : 'name', number?.[1] ?? term)
  if (filters.set) query.set('set.id', 'eq:' + filters.set)
  else if (selectedSets) {
    if (!selectedSets.length) return []
    query.set('set.id', selectedSets.map(set => set.id).join(','))
  }
  if (filters.rarity) query.set('rarity', 'eq:' + filters.rarity)
  if (filters.variant) query.set('variants.' + filters.variant, 'true')
  return api<Brief[]>(language, 'cards?' + query, signal)
}

function detailedType(source: DetailedVariant): Variant | undefined {
  const mapping: Record<string, Variant> = { normal: 'normal', holo: 'holo', reverse: 'reverse', 'reverse-holo': 'reverse' }
  return mapping[source.type]
}

export async function cardVariants(language: CatalogLanguage, brief: Brief): Promise<Card[]> {
  const card = await api<Detail>(language, 'cards/' + encodeURIComponent(brief.id))
  const set = await api<SetDetail>(language, 'sets/' + encodeURIComponent(card.set.id)).catch(() => undefined)
  const dex = card.dexId?.filter(id => id >= 1 && id <= 1025)
  const base = {
    source: 'tcgdex' as const, sourceId: card.id, name: card.name, number: String(card.localId), language,
    setCode: card.set.id, setName: card.set.name, setTotal: set?.cards?.length || card.set.cardCount.total || undefined,
    series: set?.serie?.name, seriesId: set?.serie?.id, dex,
    pokemonNames: dex?.map(id => pokedex[id - 1].name),
    rarity: card.rarity, image: cdnImage(card.image),
  }
  const results: Card[] = []
  for (const row of card.variants_detailed ?? []) {
    if (!row.variantId) continue
    const id = cardKey(language, card.id, row.variantId)
    if (results.some(item => item.id === id)) continue
    const variantType = detailedType(row)
    const variantFlags: Variant[] = row.stamp?.includes('1st-edition') ? ['firstEdition'] : []
    const label = [variantType ? variants[variantType] : row.type,
      row.subtype, row.size !== 'standard' ? row.size : undefined, ...(row.stamp ?? [])].filter(Boolean).join(' · ')
    results.push({ ...base, id, variant: label, variantType, variantFlags,
      image: cdnImage(row.image) ?? base.image })
  }
  for (const key of Object.keys(variants) as Variant[]) {
    if (card.variants?.[key] && !results.some(item => item.variantType === key || item.variantFlags?.includes(key))) {
      results.push({ ...base, id: cardKey(language, card.id, key), variant: variants[key], variantType: key })
    }
  }
  return results.length ? results : [{ ...base, id: cardKey(language, card.id, 'unspecified') }]
}

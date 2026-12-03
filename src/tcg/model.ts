export const languages = {
  en: 'İngilizce', ja: 'Japonca', ko: 'Korece', 'zh-cn': 'Basitleştirilmiş Çince',
  'zh-tw': 'Geleneksel Çince',
} as const
export type CatalogLanguage = keyof typeof languages
export const manualLanguages = { ...languages, fr: 'Fransızca', de: 'Almanca', es: 'İspanyolca',
  it: 'İtalyanca', pt: 'Portekizce', id: 'Endonezce', th: 'Tayca', other: 'Diğer' } as const
export type CardLanguage = keyof typeof manualLanguages

export const variants = {
  normal: 'Normal', holo: 'Holo', reverse: 'Reverse Holo', firstEdition: '1. Baskı', wPromo: 'W Promosyon',
} as const
export type Variant = keyof typeof variants

export interface Card {
  id: string
  source: 'tcgdex' | 'manual'
  sourceId?: string
  name: string
  number: string
  language: CardLanguage
  languageName?: string
  setCode: string
  setName: string
  setTotal?: number
  series?: string
  seriesId?: string
  dex?: number[]
  pokemonNames?: string[]
  rarity?: string
  variant?: string
  variantType?: Variant
  variantFlags?: Variant[]
  image?: string
}

export interface Entry extends Card {
  quantity: number
  photo?: Blob
}

export const MAX_QUANTITY = 9999
export const cardKey = (language: CardLanguage, sourceId: string, variantId: string) =>
  JSON.stringify(['tcgdex', language, sourceId, variantId])
export const setKey = (card: Pick<Card, 'language' | 'languageName' | 'setCode' | 'setName'>) =>
  JSON.stringify([card.language, card.languageName?.toLowerCase() ?? '', (card.setCode || card.setName).toLowerCase()])
export const manualKey = (card: Pick<Card, 'language' | 'languageName' | 'setCode' | 'setName' | 'number' | 'variant'>) =>
  JSON.stringify(['manual', setKey(card), card.number.toLowerCase(), card.variant?.toLowerCase() ?? ''])
export const cardLanguage = (card: Pick<Card, 'language' | 'languageName'>) =>
  card.languageName || manualLanguages[card.language]
export const isVariant = (card: Card, variant: string) =>
  !variant || card.variantType === variant || card.variant === variant || card.variantFlags?.some(flag => flag === variant) === true

export function imageUrl(value?: string) {
  if (!value) return
  try {
    const url = new URL(value)
    if (url.origin === 'https://assets.tcgdex.net' && !url.username && !url.password &&
        url.pathname.endsWith('/low.webp')) return url.href
  } catch { /* No usable asset. */ }
}

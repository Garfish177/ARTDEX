import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const legacyKey = 'artdex.collection.v1'
const legacy = { version: 1, owned: [7, 25, 1025] }
const set = { id: 'base1', name: 'Base Set', cardCount: { total: 102 } }
const series = { id: 'base', name: 'Base' }
const charizard = { id: 'base1-4', name: 'Charizard', localId: '4' }
const japanese = { id: 'S9-014', name: 'リザードンV', localId: '014' }
const japaneseSet = { id: 'S9', name: 'スターバース', cardCount: { total: 127 } }
const detail = {
  ...charizard, dexId: [6], set, rarity: 'Rare', variants: { firstEdition: true, holo: true },
  variants_detailed: [
    { variantId: '4ffrmhcfiaejakhepqdkx7o', type: 'holo', subtype: 'unlimited', size: 'standard' },
    { variantId: 'mtltux8qtgdu4exu903oasum21juxbvx6lx', type: 'holo', subtype: 'shadowless',
      size: 'standard', stamp: ['1st-edition'] },
  ],
}

async function mockCatalog(page: Page) {
  await page.addInitScript(({ charizard, japanese, detail, set, japaneseSet, series }) => {
    const realFetch = window.fetch.bind(window)
    // WebKit can bypass Playwright routing once a page is controlled by a worker.
    window.fetch = async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input.toString(), location.href)
      if (url.origin !== 'https://api.tcgdex.net') return realFetch(input, init)
      if (init?.signal?.aborted) throw new DOMException('Aborted', 'AbortError')
      const [, , language, endpoint, id] = url.pathname.split('/')
      const brief = language === 'ja' ? japanese : charizard
      const activeSet = language === 'ja' ? japaneseSet : set
      if (endpoint === 'sets') return Response.json(id ? { ...activeSet, serie: series } : [activeSet])
      if (endpoint === 'series') return Response.json(id ? { ...series, sets: [activeSet] } : [series])
      if (endpoint === 'rarities') return Response.json(['Rare', 'Common'])
      if (id) return Response.json(language === 'ja' ? { ...japanese, dexId: [6], set: japaneseSet } : detail)
      const term = url.searchParams.get('name')?.toLowerCase()
      const number = url.searchParams.get('localId')
      const rarity = url.searchParams.get('rarity')
      const result = (!term || brief.name.toLowerCase().includes(term)) &&
        (!number || brief.localId.includes(number)) && (!rarity || rarity === 'eq:Rare') ? [brief] : []
      return Response.json(result)
    }
  }, { charizard, japanese, detail, set, japaneseSet, series })
}

async function openTcg(page: Page) {
  await page.getByRole('navigation', { name: 'Uygulama bölümleri' })
    .getByRole('button', { name: 'TCG Koleksiyonum' }).click()
}

test('v1.0 kayıtları ile TCG dil ve varyant koleksiyonları bağımsızdır', async ({ page }, testInfo) => {
  await mockCatalog(page)
  await page.addInitScript(({ legacyKey, legacy }) => {
    if (localStorage.getItem(legacyKey) === null) localStorage.setItem(legacyKey, JSON.stringify(legacy))
  }, { legacyKey, legacy })
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Koleksiyonum', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '#0007 Squirtle' })).toHaveAttribute('aria-pressed', 'true')
  await openTcg(page)
  await expect(page.getByRole('navigation', { name: 'Uygulama bölümleri' })).toHaveCSS('position', 'fixed')
  const columns = await page.locator('.tcg-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length)
  expect(columns).toBe(testInfo.project.name === 'iPhone WebKit' ? 3 : 8)
  const search = page.getByRole('searchbox', { name: 'Pokémon adı veya kart numarası' })
  const card = page.getByRole('button', { name: 'Charizard #4', exact: true })
  await expect(card).toBeVisible()
  await search.fill('yok')
  await expect(page.getByText('Bu sayfada eşleşen kart bulunamadı.')).toBeVisible()
  await search.fill('#4')
  await page.getByText('Kart filtreleri', { exact: true }).click()
  await page.getByLabel('Seri', { exact: true }).selectOption('base')
  await page.getByLabel('Set', { exact: true }).selectOption('base1')
  await page.getByLabel('Nadirlik', { exact: true }).selectOption('Rare')
  await page.getByLabel('Varyant', { exact: true }).selectOption('holo')
  await card.click()
  await expect(card).toHaveAttribute('aria-pressed', 'true')
  await expect(card.locator('xpath=..')).toHaveAttribute('data-owned', 'true')
  await page.getByRole('button', { name: 'Charizard #4 ayrıntıları' }).click()
  await expect(page.locator('.tcg-detail').getByText('#0006', { exact: true })).toBeVisible()
  const quantity = page.getByLabel('Kart adedi')
  await expect(quantity).toHaveText('1')
  await page.getByRole('button', { name: 'Adedi artır' }).click()
  await expect(quantity).toHaveText('2')
  await page.getByLabel('Kart varyantı').selectOption({ label: 'Holo · shadowless · 1st-edition' })
  await expect(quantity).toHaveText('0')
  await page.getByRole('button', { name: 'Adedi artır' }).click()
  await expect(quantity).toHaveText('1')
  await page.getByRole('button', { name: 'TCG koleksiyonuna dön' }).click()
  await page.getByRole('button', { name: 'Var', exact: true }).click()
  await expect(page.locator('.tcg-card')).toHaveCount(2)
  await page.getByRole('button', { name: 'Eksik', exact: true }).click()
  await expect(card).toHaveCount(0)
  await page.getByRole('button', { name: 'Tümü', exact: true }).click()
  await page.getByLabel('Kart dili').selectOption('ja')
  await page.getByLabel('Varyant', { exact: true }).selectOption('')
  await search.fill('リザードン')
  const foreign = page.getByRole('button', { name: 'リザードンV #014', exact: true })
  await expect(foreign).toHaveAttribute('aria-pressed', 'false')
  await foreign.click()
  await expect(foreign).toHaveAttribute('aria-pressed', 'true')
  await page.getByText('Set ilerlemesi', { exact: true }).click()
  await expect(page.getByRole('progressbar', { name: 'Base Set set ilerlemesi' })).toHaveCount(1)
  await expect(page.getByRole('progressbar', { name: 'スターバース set ilerlemesi' })).toHaveCount(1)
  expect(await page.evaluate(key => localStorage.getItem(key), legacyKey)).toBe(JSON.stringify(legacy))
})

test('manuel fotoğraf, ayrı ve birleşik yedek, çevrimdışı IndexedDB', async ({ page, context }, testInfo) => {
  test.setTimeout(165_000)
  await mockCatalog(page)
  await page.goto('./')
  await page.getByRole('button', { name: '#0001 Bulbasaur' }).click()
  await openTcg(page)
  await expect(page.getByRole('button', { name: 'Charizard #4', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Manuel kart ekle' }).click()
  await page.getByLabel('Kart adı', { exact: true }).fill('Manuel Pikachu')
  await page.getByLabel('Kart numarası', { exact: true }).fill('025')
  await page.getByLabel('Set adı', { exact: true }).fill('Kişisel Set')
  await page.getByLabel('Set kodu', { exact: true }).fill('MAN')
  await page.getByLabel('Dil', { exact: true }).selectOption('other')
  await page.getByLabel('Dil adı', { exact: true }).fill('Vietnamca')
  await page.getByLabel('Varyant', { exact: true }).fill('Damgalı')
  await page.getByLabel('Kart fotoğrafı').setInputFiles('public/icons/apple-touch-icon.png')
  await expect(page.getByText('Çevrimdışı kullanıma hazır.', { exact: true })).toBeVisible({ timeout: 65_000 })
  await page.getByRole('button', { name: 'Kartı kaydet', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Manuel Pikachu' })).toBeVisible()
  await expect(page.getByText('Vietnamca', { exact: true })).toBeVisible()
  await expect.poll(() => page.getByRole('img', { name: 'Manuel Pikachu' })
    .evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Adedi artır' }).click()
  await expect(page.getByLabel('Kart adedi')).toHaveText('2')
  await page.getByRole('button', { name: 'TCG koleksiyonuna dön' }).click()
  await page.getByText('TCG ve birleşik yedekler', { exact: true }).click()

  async function download(label: string, name: string) {
    await page.getByRole('button', { name: label, exact: true }).click()
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Dosyayı kaydet' }).click()
    const result = await download
    expect(result.suggestedFilename()).toBe(name)
    const path = testInfo.outputPath(name)
    await result.saveAs(path)
    return JSON.parse(await readFile(path, 'utf8'))
  }

  const tcg = await download('TCG yedeği hazırla', 'artdex-tcg-yedek.json')
  expect(tcg.type).toBe('artdex-tcg')
  expect(tcg.entries[0]).toMatchObject({ name: 'Manuel Pikachu', quantity: 2, languageName: 'Vietnamca' })
  expect(tcg.entries[0].photo).toMatch(/^data:image\/jpeg;base64,/)
  const combined = await download('Birleşik yedek hazırla', 'artdex-birlesik-yedek.json')
  expect(combined.artdex).toEqual({ version: 1, owned: [1] })
  expect(combined.tcg).toEqual(tcg)

  await page.getByRole('button', { name: 'Manuel Pikachu #025 ayrıntıları' }).click()
  await page.getByRole('button', { name: 'Adedi azalt' }).click()
  await expect(page.getByLabel('Kart adedi')).toHaveText('1')
  await page.getByRole('button', { name: 'TCG koleksiyonuna dön' }).click()
  await page.getByText('TCG ve birleşik yedekler', { exact: true }).click()
  await page.getByLabel('TCG veya birleşik yedeği geri yükle').setInputFiles({
    name: 'combined.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...combined, artdex: { version: 1, owned: [25] } })),
  })
  await page.getByRole('button', { name: 'Yedeği birleştir' }).click()
  await expect(page.getByText('Yedek mevcut kayıtlarla birleştirildi.')).toBeVisible()
  await expect.poll(() => page.evaluate(key => localStorage.getItem(key), legacyKey))
    .toBe(JSON.stringify({ version: 1, owned: [1, 25] }))
  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 80_000 })
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('button', { name: '#0001 Bulbasaur' })).toHaveAttribute('aria-pressed', 'true')
  await openTcg(page)
  await expect(page.getByText(/Yeni katalog aramaları internet gerektirir/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Charizard #4', exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Pokémon adı veya kart numarası' }).fill('Önbelleksiz sorgu')
  await expect(page.getByText('Bu katalog sorgusu için internet bağlantısı gerekiyor.', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Yerel kartlarım' }).click()
  await page.getByRole('button', { name: 'Manuel Pikachu #025 ayrıntıları' }).click()
  await expect(page.getByLabel('Kart adedi')).toHaveText('2')
  await expect.poll(() => page.getByRole('img', { name: 'Manuel Pikachu' })
    .evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
})

import { test, expect } from '@playwright/test'

test('arama, nesil ve sahiplik filtreleri, istatistik, kalıcı kayıt', async ({ page }) => {
  const remoteRequests: string[] = []
  page.on('request', request => {
    if (new URL(request.url()).hostname !== '127.0.0.1') remoteRequests.push(request.url())
  })
  await page.goto('./')
  const cards = page.locator('.card')
  await expect(cards).toHaveCount(1025)
  await expect(cards.first()).toHaveAccessibleName('#0001 Bulbasaur')
  await expect(cards.last()).toHaveAccessibleName('#1025 Pecharunt')
  const search = page.getByRole('searchbox', { name: 'Pokémon ara' })
  await search.fill('PIKACHU')
  const pikachu = page.getByRole('button', { name: '#0025 Pikachu', exact: true })
  await expect(cards).toHaveCount(1)
  await pikachu.click()
  await expect(pikachu).toHaveAttribute('aria-pressed', 'true')
  await expect(pikachu).toHaveCSS('background-color', 'rgb(233, 248, 237)')
  await expect(pikachu.locator('.mark svg')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Koleksiyon ilerlemesi', exact: true })).toHaveAttribute('value', '1')
  await page.getByText('Nesil istatistikleri', { exact: true }).click()
  await expect(page.getByRole('progressbar', { name: '1. nesil koleksiyon ilerlemesi', exact: true })).toHaveAttribute('value', '1')
  await page.reload()
  await search.fill('#0025')
  await expect(pikachu).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Var', exact: true }).click()
  await expect(cards).toHaveCount(1)
  await page.getByRole('button', { name: 'Eksik', exact: true }).click()
  await expect(cards).toHaveCount(0)
  await page.getByRole('button', { name: 'Filtreleri temizle' }).click()
  await page.getByRole('combobox', { name: 'Nesil' }).selectOption('9')
  await expect(cards).toHaveCount(120)
  await search.fill('0025')
  await expect(cards).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Nesil' }).selectOption('1')
  await pikachu.click()
  await expect(pikachu).toHaveAttribute('aria-pressed', 'false')
  expect(remoteRequests).toEqual([])
})

test('JSON yedekleme, geri yükleme, geçersiz yedek ve tema', async ({ page }, testInfo) => {
  await page.goto('./')
  const bulbasaur = page.getByRole('button', { name: '#0001 Bulbasaur' })
  await bulbasaur.click()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Yedekle' }).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toBe('artdex-yedek.json')
  const path = testInfo.outputPath('backup.json')
  await download.saveAs(path)
  await bulbasaur.click()
  const chooseFile = async () => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByRole('button', { name: 'Geri yükle', exact: true }).click(),
    ])
    return chooser
  }
  await (await chooseFile()).setFiles(path)
  await page.getByRole('button', { name: 'Yedeği geri yükle', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(bulbasaur).toHaveAttribute('aria-pressed', 'true')
  await (await chooseFile()).setFiles({
    name: 'bad.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, owned: [1026] })),
  })
  await expect(page.getByRole('alert')).toContainText('geçerli bir ArtDex JSON yedeği değil')
  await expect(bulbasaur).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Koyu temaya geç' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Açık temaya geç' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})

test('duyarlı sütun düzeni ve yatay taşma kontrolü', async ({ page }, testInfo) => {
  await page.goto('./')
  const sizes = testInfo.project.name === 'iPhone WebKit'
    ? [[390, 844, 3], [320, 844, 3], [844, 390, 3]]
    : [[1440, 844, 8], [1280, 844, 7], [1024, 844, 6]]
  for (const [width, height, columns] of sizes) {
    await page.setViewportSize({ width, height })
    const size = await page.locator('.pokemon-grid').evaluate(grid => ({
      columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
      width: document.documentElement.scrollWidth,
    }))
    expect(size).toEqual({ columns, width })
  }
})

test('ilk çevrimiçi yüklemeden sonra çevrimdışı katalog, görsel ve kayıt', async ({ page, context }) => {
  await page.goto('./')
  const offlineStatus = page.getByText('Çevrimdışı kullanıma hazır.', { exact: true })
  await expect(offlineStatus).toBeVisible({ timeout: 60_000 })
  const cachedArtwork = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    const prefix = `artdex:${registration.scope}:`
    const cache = await caches.open((await caches.keys()).find(key => key.startsWith(prefix))!)
    const paths = (await cache.keys()).map(request => new URL(request.url).pathname)
    const images = paths.filter(path => path.endsWith('.webp'))
    return { scope: new URL(registration.scope).pathname, images: images.map(path => Number(path.match(/(\d+)\.webp$/)?.[1])).sort((a, b) => a - b) }
  })
  expect(cachedArtwork.scope).toBe('/ARTDEX/')
  expect(cachedArtwork.images).toEqual(Array.from({ length: 1025 }, (_, index) => index + 1))
  await page.getByRole('button', { name: 'Çevrimdışı bildirimini kapat' }).click()
  await expect(offlineStatus).toHaveCount(0)
  await context.setOffline(true)
  await page.reload()
  const search = page.getByRole('searchbox')
  await expect(search).toBeVisible()
  await search.fill('1025')
  const last = page.getByRole('button', { name: '#1025 Pecharunt' })
  await expect(last).toBeVisible()
  await expect.poll(() => last.locator('img').evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
  await last.click()
  await page.reload()
  await search.fill('1025')
  await expect(last).toHaveAttribute('aria-pressed', 'true')
})

test('Pages alt dizininde manifest, Apple Touch Icon ve safe area ayarları', async ({ page, request }) => {
  await page.goto('./')
  const manifestPath = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifestUrl = new URL(manifestPath!, page.url())
  expect(manifestUrl.pathname).toBe('/ARTDEX/manifest.webmanifest')
  expect((await request.get(new URL('/artdex/', page.url()).href)).status()).toBe(404)
  const manifest = await (await request.get(manifestUrl.href)).json()
  expect(manifest.display).toBe('standalone')
  for (const key of ['id', 'scope', 'start_url']) {
    expect(new URL(manifest[key], manifestUrl).pathname).toBe('/ARTDEX/')
  }
  for (const icon of manifest.icons) {
    const url = new URL(icon.src, manifestUrl)
    expect(url.pathname).toMatch(/^\/ARTDEX\/icons\//)
    expect((await request.get(url.href)).ok()).toBe(true)
  }
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/)
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes')
  const touchIcon = await page.locator('link[rel="apple-touch-icon"]').evaluate(async link => {
    const image = new Image()
    image.src = (link as HTMLLinkElement).href
    await image.decode()
    return [new URL(image.src).pathname, image.naturalWidth, image.naturalHeight]
  })
  expect(touchIcon).toEqual(['/ARTDEX/icons/apple-touch-icon.png', 180, 180])
})

test('standalone paylaşımında JSON dosyası ve yerel geri yükleme', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true })
    Object.defineProperty(navigator, 'canShare', { value: ({ files }: ShareData) => files?.length === 1 })
    Object.defineProperty(navigator, 'share', { value: async ({ files }: ShareData) => {
      const file = files![0]
      sessionStorage.setItem('test-shared-backup', JSON.stringify({
        name: file.name,
        type: file.type,
        body: await file.text(),
      }))
    } })
  })
  await page.goto('./')
  const bulbasaur = page.getByRole('button', { name: '#0001 Bulbasaur' })
  await bulbasaur.click()
  await expect(bulbasaur).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Yedekle' }).click()
  const shared = () => page.evaluate(() => sessionStorage.getItem('test-shared-backup'))
  await expect.poll(shared).not.toBeNull()
  const { name, type, body } = JSON.parse((await shared())!)
  expect(name).toBe('artdex-yedek.json')
  expect(type).toBe('application/json')
  expect(JSON.parse(body)).toEqual({ version: 1, owned: [1] })
  await bulbasaur.click()
  await page.locator('input[type=file]').setInputFiles({ name, mimeType: type, buffer: Buffer.from(body) })
  await page.getByRole('button', { name: 'Yedeği geri yükle', exact: true }).click()
  await expect(bulbasaur).toHaveAttribute('aria-pressed', 'true')
})

test('yeni service worker sürümüyle koleksiyon ve tema korunur', async ({ page, context }) => {
  test.setTimeout(150_000)
  await page.goto('./')
  await expect(page.getByText('Çevrimdışı kullanıma hazır.', { exact: true })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('button', { name: '#0001 Bulbasaur' }).click()
  await page.getByRole('button', { name: 'Koyu temaya geç' }).click()
  const original = await page.evaluate(() => localStorage.getItem('artdex.collection.v1'))
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    await navigator.serviceWorker.register(new URL('sw.js?test-update', registration.scope), { scope: registration.scope })
  })
  await expect.poll(() => page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    return registration.waiting?.scriptURL
  }), { timeout: 60_000 }).toContain('?test-update')
  await expect(page.getByText('Yeni sürüm hazır', { exact: true })).toBeVisible()
  expect(new URL(await page.evaluate(() => navigator.serviceWorker.controller!.scriptURL)).search).toBe('')
  await context.setOffline(true)
  await page.getByRole('button', { name: 'Güncelle', exact: true }).click()
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL))
    .toContain('?test-update')
  await expect(page.getByRole('button', { name: '#0001 Bulbasaur' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByText('Çevrimdışı kullanıma hazır.', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('artdex.collection.v1'))).toBe(original)
})

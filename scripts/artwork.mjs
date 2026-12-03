import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import sharp from 'sharp'

const total = 1025
const data = new URL('../src/data/pokemon.json', import.meta.url)
const artwork = new URL('../public/artwork/', import.meta.url)
const csv = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/'
const sprites = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/'
const generationEnds = [151, 251, 386, 493, 649, 721, 809, 905, 1025]
const imagePath = id => new URL(`${id}.webp`, artwork)

async function download(url) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(25_000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      if (attempt === 3) throw new Error(url, { cause: error })
      await new Promise(resolve => setTimeout(resolve, 500 * 2 ** attempt))
    }
  }
}

async function runPool(items, work) {
  let index = 0
  await Promise.all(Array.from({ length: 12 }, async () => {
    while (index < items.length) await work(items[index++])
  }))
}

async function verify(pokemon) {
  if (pokemon.length !== total) throw new Error(`Beklenen kayıt sayısı: ${total}`)
  pokemon.forEach(({ id, name, generation }, index) => {
    if (id !== index + 1 || !name?.trim() || generation !== generationEnds.findIndex(end => id <= end) + 1) {
      throw new Error(`Hatalı Pokédex kaydı: #${index + 1}`)
    }
  })
  if (new Set(pokemon.map(item => item.name)).size !== total) throw new Error('Yinelenen İngilizce ad')
  const files = (await readdir(artwork)).filter(file => file.endsWith('.webp'))
  if (files.length !== total) throw new Error(`Beklenen WebP sayısı: ${total}, bulunan: ${files.length}`)
  const hashes = new Set()
  await runPool(pokemon, async ({ id }) => {
    try {
      const buffer = await readFile(imagePath(id))
      const image = sharp(buffer, { failOn: 'warning' })
      const metadata = await image.metadata()
      if (metadata.format !== 'webp' || !metadata.width || !metadata.height || Math.max(metadata.width, metadata.height) > 256) {
        throw new Error('WebP biçimi veya boyutu geçersiz')
      }
      const stats = await image.stats()
      if (stats.isOpaque === false && stats.channels[3].max === 0) throw new Error('Görsel tamamen saydam')
      const hash = createHash('sha256').update(buffer).digest('hex')
      if (hashes.has(hash)) throw new Error('Yinelenen görsel')
      hashes.add(hash)
    } catch (error) {
      throw new Error(`Hatalı veya eksik görsel: #${id}`, { cause: error })
    }
  })
  console.log(`${total} sıralı Pokédex kaydı ve ${files.length} WebP doğrulandı.`)
}

async function sync() {
  const [species, names] = await Promise.all([
    download(csv + 'pokemon_species.csv'),
    download(csv + 'pokemon_species_names.csv'),
  ])
  const english = new Map()
  for (const line of names.toString('utf8').split(/\r?\n/)) {
    const [id, language, name] = line.split(',')
    if (language === '9') english.set(Number(id), name)
  }
  const pokemon = species.toString('utf8').trim().split(/\r?\n/).slice(1).map(line => {
    const [id, , generation] = line.split(',')
    return { id: Number(id), name: english.get(Number(id)), generation: Number(generation) }
  }).filter(({ id }) => id >= 1 && id <= total).sort((a, b) => a.id - b.id)

  await mkdir(artwork, { recursive: true })
  let completed = 0
  await runPool(pokemon, async ({ id }) => {
    const file = imagePath(id)
    const existing = await readFile(file).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (!existing) {
      const png = await download(`${sprites}${id}.png`)
      const webp = await sharp(png).resize(256, 256, { fit: 'inside' }).webp({ quality: 82 }).toBuffer()
      const temporary = new URL(`${id}.tmp`, artwork)
      await writeFile(temporary, webp)
      await rename(temporary, file)
    }
    if (++completed % 100 === 0) console.log(`Görseller: ${completed}/${total}`)
  })
  await verify(pokemon)
  await mkdir(new URL('.', data), { recursive: true })
  await writeFile(data, '[\n' + pokemon.map(item => '  ' + JSON.stringify(item)).join(',\n') + '\n]\n')
}

if (process.argv.includes('--verify')) await verify(JSON.parse(await readFile(data, 'utf8')))
else await sync()

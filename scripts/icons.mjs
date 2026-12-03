import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const directory = new URL('../public/icons/', import.meta.url)
const svg = await readFile(new URL('artdex.svg', directory))
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  await sharp(svg, { density: 384 }).resize(size).flatten({ background: '#6748e7' })
    .png().toFile(fileURLToPath(new URL(name + '.png', directory)))
}
const mark = await sharp(svg, { density: 384 }).resize(360).png().toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 3, background: '#6748e7' } })
  .composite([{ input: mark }]).png()
  .toFile(fileURLToPath(new URL('maskable-512.png', directory)))

import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

function offlineWorker(): Plugin {
  let outDir: string
  return {
    name: 'artdex-offline',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const files = (await readdir(outDir, { recursive: true, withFileTypes: true }))
        .filter(file => file.isFile())
        .map(file => resolve(file.parentPath, file.name))
        .sort()
      const hash = createHash('sha256')
      const template = await readFile(new URL('./scripts/sw.js', import.meta.url), 'utf8')
      hash.update(template)
      const assets = files.map(file => file.slice(outDir.length + 1).replaceAll('\\', '/'))
      for (let index = 0; index < files.length; index += 32) {
        const batch = await Promise.all(files.slice(index, index + 32).map(file => readFile(file)))
        batch.forEach((bytes, offset) => hash.update(assets[index + offset]).update(bytes))
      }
      await writeFile(resolve(outDir, 'sw.js'), template
        .replace('/* VERSION */', JSON.stringify(hash.digest('hex').slice(0, 16)))
        .replace('/* ASSETS */', JSON.stringify(assets)))
    },
  }
}

export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? '/ARTDEX/' : '/',
  plugins: [react(), offlineWorker()],
}))

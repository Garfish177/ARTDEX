import { readFile } from 'node:fs/promises'
import { preview } from 'vite'

const worker = await readFile(new URL('../dist/sw.js', import.meta.url), 'utf8')
const simulatedUpdate = worker.replace(/^const version = "[a-f0-9]+"/, '$& + "-test-update"')

await preview({
  configFile: false,
  base: '/ARTDEX/',
  preview: { host: '127.0.0.1', port: 4173, strictPort: true },
  plugins: [{
    name: 'artdex-update-test',
    configurePreviewServer({ middlewares }) {
      middlewares.use((request, response, next) => {
        if (request.url !== '/ARTDEX/sw.js?test-update') return next()
        response.setHeader('Content-Type', 'text/javascript')
        response.end(simulatedUpdate)
      })
    },
  }],
})

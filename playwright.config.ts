import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4173/ARTDEX/' },
  webServer: {
    command: 'node tests/serve.mjs',
    url: 'http://127.0.0.1:4173/ARTDEX/',
  },
  projects: [
    { name: 'Windows Chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'iPhone WebKit', use: { ...devices['iPhone 13'] } },
  ],
})

import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  use: {
    baseURL: 'http://127.0.0.1:3003',
    headless: true,
  },
  webServer: {
    command: 'node server/index.js',
    url: 'http://127.0.0.1:3003',
    reuseExistingServer: true,
    env: { NODE_ENV: 'production', PORT: '3003' },
    timeout: 120000,
  },
})

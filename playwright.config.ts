import { defineConfig } from '@playwright/test'

const publicUrl = process.env.TRADE_CREDIT_URL

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: publicUrl ?? 'http://127.0.0.1:4173',
    launchOptions: { executablePath: process.env.TRADE_CREDIT_CHROME },
  },
  webServer: publicUrl ? undefined : {
    command: 'npm run demo -- --port 4173 --strictPort',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
  },
})

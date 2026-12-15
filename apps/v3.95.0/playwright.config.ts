import { defineConfig, devices } from '@playwright/test'
import 'dotenv/config'

const port = process.env.PORT || '3000'

export default defineConfig({
  testDir: './repro',
  testMatch: '**/*e2e.spec.ts',
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 120_000,
  reporter: process.env.CI ? 'list' : 'html',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], channel: 'chromium' },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    url: `http://localhost:${port}/admin`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: { PORT: port },
  },
})

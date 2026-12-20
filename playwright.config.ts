import { defineConfig } from '@playwright/test'
import { randomBytes } from 'node:crypto'

const baseURL = 'http://127.0.0.1:4317'
export default defineConfig({
  use: { baseURL, channel: process.env.CHROME_CHANNEL, actionTimeout: 4000 },
  timeout: 45000,
  testDir: './tests/e2e',
  testMatch: '**/*.e2e.ts',
  webServer: {
    command: process.env.TEST_DEV ? 'npm run dev' : 'npm start',
    url: baseURL + '/api/setup',
    env: { PORT: '4317', FREEBOOKS_DB: ':memory:', BETTER_AUTH_SECRET: randomBytes(48).toString('hex') },
  },
})

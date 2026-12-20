import { resolve } from 'node:path'
import { defineConfig } from '@playwright/test'

const cwd = resolve(import.meta.dirname, '..')
const api = 'http://127.0.0.1:8100'
const web = 'http://127.0.0.1:5174'

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: web },
  webServer: [
    {
      command: 'npm run dev:api -- --port 8100',
      cwd,
      env: { PIKA_DATABASE_PATH: ':memory:' },
      url: api + '/api/health',
    },
    {
      command: 'npm run dev:web -- --mode e2e --port 5174',
      cwd,
      env: { API_TARGET: api },
      url: web,
    },
  ],
})

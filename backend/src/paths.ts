import { resolve } from 'node:path'

// All npm scripts run from the repository root, including the compiled server.
export const localDatabase = resolve('.data/creation.sqlite3')
export const resultImage = resolve('backend/fixtures/result.png')

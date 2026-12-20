import { rmSync } from 'node:fs'
import { localDatabase } from './paths.js'

if (process.env.PIKA_DATABASE_PATH) {
  console.error('Reset refused while PIKA_DATABASE_PATH is set.')
  process.exit(1)
}

for (const extension of ['', '-journal', '-wal', '-shm']) {
  rmSync(localDatabase + extension, { force: true })
}
console.log('Local SQLite data cleared.')

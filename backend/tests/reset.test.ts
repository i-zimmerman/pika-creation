import { spawnSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { expect, onTestFinished, test } from 'vitest'

test('reset only clears the default database and its sidecars', () => {
  // Exercise the real reset command in an isolated project directory.
  const root = mkdtempSync(join(tmpdir(), 'pika-reset-'))
  onTestFinished(() => rmSync(root, { recursive: true, force: true }))
  const data = join(root, '.data')
  mkdirSync(data)
  const files = ['creation.sqlite3', 'creation.sqlite3-wal', 'creation.sqlite3-shm', 'other.db']
  for (const file of files) writeFileSync(join(data, file), 'test')

  const script = resolve(import.meta.dirname, '../src/reset.ts')
  function reset(databasePath: string) {
    return spawnSync(process.execPath, ['--import', import.meta.resolve('tsx'), script], {
      cwd: root,
      env: { ...process.env, PIKA_DATABASE_PATH: databasePath },
    })
  }

  expect(reset(join(data, 'other.db')).status).toBe(1)
  expect(readdirSync(data).sort()).toEqual(files.sort())
  expect(reset('').status).toBe(0)
  expect(readdirSync(data)).toEqual(['other.db'])
})

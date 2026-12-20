import { randomUUID } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { Generation, GenerationInput } from '../../shared/generation.js'
import { createApp, type AppOptions } from '../src/app.js'
import { ProviderError } from '../src/providers/image-provider.js'

const example: GenerationInput = {
  prompt: '  A tiny astronaut exploring a bioluminescent forest.  ',
  aspectRatio: '16:9',
  style: 'Cinematic',
}
const fixture = '/api/fixtures/result.png'

function temporaryFile(name: string) {
  const dir = mkdtempSync(join(tmpdir(), 'pika-test-'))
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }))
  return join(dir, name)
}

// Each test gets its own HTTP server and database. Only restart tests reuse a file.
async function start(options: AppOptions = {}) {
  const app = await createApp({
    databasePath: ':memory:',
    queueDelayMs: 1,
    mockDelayMs: 1,
    ...options,
  })
  let closing: Promise<void> | undefined
  const close = () => (closing ??= app.close())
  onTestFinished(close)
  await app.listen(0, '127.0.0.1')
  const origin = await app.getUrl()
  const get = (path: string) => fetch(origin + path)

  async function post(input: unknown = example, key?: string) {
    const response = await fetch(origin + '/api/generations', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key !== undefined && { 'Idempotency-Key': key }),
      },
      body: JSON.stringify(input),
    })
    return { status: response.status, body: await response.json() }
  }

  async function history() {
    const response = await get('/api/generations')
    expect(response.status).toBe(200)
    const { items } = (await response.json()) as { items: Generation[] }
    return items
  }

  function latest(status: Generation['status']) {
    return vi.waitFor(
      async () => {
        const [item] = await history()
        if (!item) throw new Error('No generation in history')
        expect(item.status).toBe(status)
        return item
      },
      { interval: 5, timeout: 2_000 },
    )
  }

  return { close, get, post, history, latest }
}

test('returns the saved queued snapshot before the provider starts', async () => {
  const api = await start({ queueDelayMs: 30_000 })
  const health = await api.get('/api/health')
  expect(health.status).toBe(200)
  expect(await health.json()).toEqual({ status: 'ok', database: 'sqlite' })
  expect(await api.history()).toEqual([])
  const accepted = await api.post()
  expect(accepted.status).toBe(202)
  const item = await api.latest('queued')
  expect(item).toEqual(accepted.body)
  expect(item).toEqual({
    ...example,
    id: 1,
    status: 'queued',
    createdAt: item.createdAt,
    updatedAt: item.createdAt,
    error: null,
    assetUrl: null,
  })
  expect(Date.parse(item.createdAt)).not.toBeNaN()
  expect(item.createdAt).toMatch(/(Z|\+00:00)$/)
})

test('processing and success share one ID and serve a real PNG', async () => {
  const api = await start({ queueDelayMs: 20, mockDelayMs: 200 })
  const queued = (await api.post()).body as Generation
  const running = await api.latest('processing')
  expect(running).toMatchObject({
    id: queued.id,
    createdAt: queued.createdAt,
    assetUrl: null,
    error: null,
  })
  const done = await api.latest('succeeded')
  expect(done).toMatchObject({
    ...example,
    id: queued.id,
    createdAt: queued.createdAt,
    assetUrl: fixture,
    error: null,
  })
  expect(Date.parse(running.updatedAt)).toBeGreaterThan(Date.parse(queued.updatedAt))
  expect(Date.parse(done.updatedAt)).toBeGreaterThan(Date.parse(running.updatedAt))
  const image = await api.get(fixture)
  expect(image.status).toBe(200)
  expect(image.headers.get('content-type')).toBe('image/png')
  expect(
    Buffer.from(await image.arrayBuffer())
      .subarray(0, 8)
      .toString('hex'),
  ).toBe('89504e470d0a1a0a')
  for (const name of ['result.jpg', 'package.json']) {
    const response = await api.get('/api/fixtures/' + name)
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ code: 'not_found' })
  }
})

test('only a trimmed, case-insensitive fail rejects asynchronously and releases the slot', async () => {
  const api = await start({ mockDelayMs: 150 })
  const input = { ...example, prompt: '\t  FaIL \n', style: 'Illustration' }
  expect(await api.post(input)).toMatchObject({ status: 202, body: { status: 'queued' } })
  await api.latest('processing')
  const failed = await api.latest('failed')
  expect(failed).toMatchObject({ ...input, error: { code: 'mock_failed' }, assetUrl: null })
  expect((await api.post({ ...example, prompt: 'failure' })).status).toBe(202)
  const done = await api.latest('succeeded')
  expect(await api.history()).toEqual([done, failed])
})

test.each([
  { prompt: '' },
  { prompt: ' \t\n ' },
  { prompt: null },
  { prompt: 123 },
  { prompt: undefined },
  { style: undefined },
  { aspectRatio: undefined },
  { aspectRatio: '4:3' },
  { aspectRatio: 'Auto' },
  { style: 'Pixel Art' },
  { modelId: 'nano-banana' },
  { format: 'PNG' },
  { referenceIds: [] },
  { status: 'succeeded' },
  { createdAt: '2021-06-01T00:00:00Z' },
])('rejects invalid or unsupported fields %o without creating history', async (fields) => {
  const api = await start()
  const rejected = await api.post({ ...example, ...fields })
  expect(rejected).toMatchObject({
    status: 422,
    body: { code: 'invalid_input', message: expect.any(String) },
  })
  expect(await api.history()).toEqual([])
})

test('rejects a malformed request key instead of treating it as a new action', async () => {
  const api = await start()
  expect(await api.post(example, 'bad-key')).toMatchObject({
    status: 422,
    body: { code: 'invalid_input' },
  })
  expect(await api.history()).toEqual([])
})

test('preserves all nine combinations and orders repeated prompts newest first', async () => {
  const api = await start()
  const expected: Generation[] = []
  for (const aspectRatio of ['1:1', '16:9', '9:16']) {
    for (const style of ['Photorealistic', 'Illustration', 'Cinematic']) {
      const input = { ...example, aspectRatio, style }
      expect((await api.post(input)).status).toBe(202)
      const result = await api.latest('succeeded')
      expect(result).toMatchObject(input)
      expected.unshift(result)
    }
  }
  expect(await api.history()).toEqual(expected)
})

test.each([true, false])(
  'admits one of six concurrent actions (with keys: %s)',
  async (withKeys) => {
    const api = await start({ queueDelayMs: 30_000 })
    const results = await Promise.all(
      Array.from({ length: 6 }, () => api.post(example, withKeys ? randomUUID() : undefined)),
    )
    expect(results.map((r) => r.status).sort()).toEqual([202, 409, 409, 409, 409, 409])
    for (const result of results) {
      if (result.status === 409) expect(result.body).toMatchObject({ code: 'busy' })
    }
    expect(await api.history()).toHaveLength(1)
  },
)

test('concurrent replays share the same generation and processing still blocks new actions', async () => {
  const api = await start({ mockDelayMs: 30_000 })
  const key = randomUUID()
  const results = await Promise.all(Array.from({ length: 6 }, () => api.post(example, key)))
  expect(results.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 200, 202])
  for (const result of results) expect(result.body).toMatchObject({ id: 1 })
  const running = await api.latest('processing')
  expect(await api.post()).toMatchObject({ status: 409, body: { code: 'busy' } })
  expect(await api.history()).toEqual([running])
})

test('the request key identifies an action even when another action has started', async () => {
  const api = await start({ mockDelayMs: 150 })
  const key = randomUUID()
  expect((await api.post(example, key)).status).toBe(202)
  const done = await api.latest('succeeded')
  expect(await api.post({ ...example, style: 'Illustration' }, key)).toMatchObject({
    status: 409,
    body: { code: 'key_reused' },
  })
  expect(await api.post(example, randomUUID())).toMatchObject({ status: 202, body: { id: 2 } })
  expect(await api.post(example, key)).toEqual({ status: 200, body: done })
  expect(await api.history()).toHaveLength(2)
})

test.each(['queued', 'processing'] as const)(
  'restart fails only interrupted %s work',
  async (status) => {
    const databasePath = temporaryFile('history.sqlite3')
    const first = await start({ databasePath })
    await first.post()
    const done = await first.latest('succeeded')
    await first.post({ ...example, prompt: 'fail' })
    const failed = await first.latest('failed')
    await first.close()

    const key = randomUUID()
    const second = await start({
      databasePath,
      queueDelayMs: status === 'queued' ? 30_000 : 1,
      mockDelayMs: 30_000,
    })
    expect(await second.history()).toEqual([failed, done])
    await second.post(example, key)
    const pending = await second.latest(status)
    await second.close()

    const restarted = await start({ databasePath })
    const interrupted = await restarted.latest('failed')
    expect(interrupted).toMatchObject({
      id: pending.id,
      createdAt: pending.createdAt,
      error: { code: 'server_restarted' },
      assetUrl: null,
    })
    expect(await restarted.history()).toEqual([interrupted, failed, done])
    expect(await restarted.post(example, key)).toEqual({ status: 200, body: interrupted })
    expect((await restarted.post()).status).toBe(202)
  },
)

test('existing SQLite history and request keys survive the backend change', async () => {
  const databasePath = temporaryFile('existing.sqlite3')
  const db = new DatabaseSync(databasePath)
  const key = randomUUID()
  const time = '2026-12-18T09:27:39.123456+00:00'
  const json = String.raw`{"prompt": "Orbit \ud83d\ude80", "aspectRatio": "16:9", "style": "Cinematic"}`
  try {
    db.exec(`CREATE TABLE generations (
      id INTEGER PRIMARY KEY, request_key VARCHAR(36) UNIQUE, inputs JSON NOT NULL,
      status VARCHAR NOT NULL, created_at VARCHAR NOT NULL, updated_at VARCHAR NOT NULL,
      asset_url VARCHAR, error JSON
    )`)
    db.prepare("INSERT INTO generations VALUES (41, ?, ?, 'succeeded', ?, ?, ?, NULL)").run(
      key,
      json,
      time,
      time,
      fixture,
    )
  } finally {
    db.close()
  }
  const api = await start({ databasePath })
  const saved = await api.latest('succeeded')
  const input = { ...example, prompt: 'Orbit 🚀' }
  expect(saved).toMatchObject({
    ...input,
    id: 41,
    createdAt: '2026-12-18T09:27:39.123456Z',
    assetUrl: fixture,
  })
  expect(await api.post(input, key.toUpperCase())).toEqual({ status: 200, body: saved })
  expect(await api.post()).toMatchObject({ status: 202, body: { id: 42 } })
})

test.each(['succeeded', 'failed'] as const)(
  'a SQLite lock while saving %s does not repeat the provider call',
  async (status) => {
    const databasePath = temporaryFile('locked.sqlite3')
    const writer = new DatabaseSync(databasePath)
    onTestFinished(() => writer.close())
    const generate = vi.fn(async () => {
      writer.exec('BEGIN IMMEDIATE')
      if (status === 'failed') throw new ProviderError('mock_failed', 'Rejected')
      return fixture
    })
    const api = await start({ databasePath, provider: { generate } })
    await api.post()
    await vi.waitFor(() => expect(generate).toHaveBeenCalledOnce())
    expect(await api.latest('processing')).toMatchObject({ assetUrl: null })
    writer.exec('ROLLBACK')
    const result = await api.latest(status)
    if (status === 'failed') expect(result.error?.code).toBe('mock_failed')
    else expect(result.assetUrl).toBe(fixture)
    expect(generate).toHaveBeenCalledOnce()
  },
)

test('unexpected provider errors stay private and allow the next submission', async () => {
  const provider = { generate: vi.fn().mockRejectedValue(new Error('private detail')) }
  const api = await start({ provider })
  await api.post()
  const failed = await api.latest('failed')
  expect(failed).toMatchObject({ error: { code: 'provider_error' }, assetUrl: null })
  expect(failed.error?.message).not.toContain('private detail')
  expect((await api.post()).status).toBe(202)
})

test.each(['missing.png', '.'])(
  'a missing or invalid fixture (%s) cannot yield a successful job',
  async (name) => {
    const api = await start({ fixturePath: temporaryFile(name) })
    const response = await api.get(fixture)
    expect(response.status).toBe(404)
    expect(await response.json()).toMatchObject({ code: 'not_found' })
    await api.post()
    expect(await api.latest('failed')).toMatchObject({
      error: { code: 'provider_error' },
      assetUrl: null,
    })
  },
)

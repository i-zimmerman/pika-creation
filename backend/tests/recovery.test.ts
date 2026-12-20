import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { expect, onTestFinished, test, vi } from 'vitest'
import type { GenerationInput } from '../../shared/generation.js'
import { GenerationService } from '../src/generations/generation.service.js'
import { GenerationStore } from '../src/generations/generation.store.js'

const input: GenerationInput = { prompt: 'First light', aspectRatio: '1:1', style: 'Illustration' }

function setup() {
  const store = new GenerationStore(new DatabaseSync(':memory:'))
  store.initialize()
  const generate = vi.fn(async () => '/api/fixtures/result.png')
  const service = new GenerationService(store, { generate }, 1)
  onTestFinished(async () => {
    await service.onModuleDestroy()
    store.onApplicationShutdown()
  })
  return { service, store, generate }
}

test('an insert that committed before throwing still starts exactly one task', async () => {
  const { service, store, generate } = setup()
  const insert = store.submit.bind(store)
  vi.spyOn(store, 'submit').mockImplementationOnce((...args) => {
    insert(...args)
    throw new Error('Lost insert acknowledgement')
  })

  const key = randomUUID()
  const first = await service.submit(input, key)
  const replay = await service.submit(input, key)
  expect(replay.item.id).toBe(first.item.id)
  await vi.waitFor(() => expect(store.currentStatus(first.item.id)).toBe('succeeded'))
  expect(store.history()).toHaveLength(1)
  expect(generate).toHaveBeenCalledOnce()
})

test('a lost reply after a status update never repeats the provider or undoes success', async () => {
  const { service, store, generate } = setup()
  vi.spyOn(store, 'currentStatus').mockImplementationOnce(() => {
    throw Object.assign(new Error('Confirmation temporarily locked'), { errcode: 5 })
  })
  const update = store.transition.bind(store)
  vi.spyOn(store, 'transition').mockImplementation((...args) => {
    update(...args)
    throw new Error('Lost update acknowledgement')
  })

  const { item } = await service.submit(input)
  await vi.waitFor(() =>
    expect(store.history()[0]).toMatchObject({ id: item.id, status: 'succeeded' }),
  )
  expect(generate).toHaveBeenCalledOnce()
  expect(store.transition).toHaveBeenCalledTimes(2)
})

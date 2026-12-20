import { afterEach, expect, test, vi } from 'vitest'
import { createGeneration, GenerationRejected, getHistory } from './api'
import type { GenerationInput } from '@contract/generation'

const input: GenerationInput = {
  prompt: '  Lighthouse  ',
  aspectRatio: '9:16',
  style: 'Illustration',
}
const signal = new AbortController().signal

afterEach(() => vi.unstubAllGlobals())

test('a lost response reuses the exact body and key, a new action gets a fresh key', async () => {
  const fetch = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Network unavailable'))
    .mockResolvedValueOnce(Response.json({ id: 1 }))
    .mockResolvedValueOnce(Response.json({ id: 2 }, { status: 202 }))
  vi.stubGlobal('fetch', fetch)

  await expect(createGeneration(input, signal)).resolves.toEqual({ id: 1 })
  await expect(createGeneration(input, signal)).resolves.toEqual({ id: 2 })
  const requests = fetch.mock.calls.map(([, options]) => options)
  expect(requests).toHaveLength(3)
  for (const request of requests) {
    expect(request.method).toBe('POST')
    expect(JSON.parse(request.body)).toEqual(input)
    expect(request.headers['Idempotency-Key']).toMatch(/^[a-f0-9-]{36}$/)
  }
  expect(requests[1].headers).toEqual(requests[0].headers)
  expect(requests[2].headers['Idempotency-Key']).not.toBe(requests[0].headers['Idempotency-Key'])
})

test.each([409, 422])('a server rejection (%i) is final for this action', async (status) => {
  const fetch = vi.fn().mockResolvedValue(Response.json({ message: 'Rejected' }, { status }))
  vi.stubGlobal('fetch', fetch)
  await expect(createGeneration(input, signal)).rejects.toThrow(GenerationRejected)
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('bounds redelivery during an outage', async () => {
  const fetch = vi.fn().mockRejectedValue(new TypeError('Offline'))
  vi.stubGlobal('fetch', fetch)
  await expect(createGeneration(input, signal)).rejects.toThrow('Offline')
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('leaving the page interrupts delivery', async () => {
  const fetch = vi.fn().mockRejectedValue(new DOMException('Canceled', 'AbortError'))
  vi.stubGlobal('fetch', fetch)
  await expect(createGeneration(input, AbortSignal.abort())).rejects.toThrow('Canceled')
  expect(fetch).toHaveBeenCalledTimes(1)
})

test('a missing history payload cannot be mistaken for an empty workspace', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({})))
  await expect(getHistory(signal)).rejects.toThrow('Invalid history')
})

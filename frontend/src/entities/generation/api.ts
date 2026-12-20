import type { Generation, GenerationInput } from '@contract/generation'

const path = '/api/generations'

export class GenerationRejected extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export async function getHistory(signal: AbortSignal): Promise<Generation[]> {
  const response = await fetch(path, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Cannot load history')
  const history = await response.json()
  if (!Array.isArray(history.items)) throw new Error('Invalid history')
  return history.items
}

/** If the acknowledgement is lost, redeliver the same action once with its original key. */
export async function createGeneration(input: GenerationInput, signal: AbortSignal) {
  const headers = { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() }
  const body = JSON.stringify(input)

  async function send(): Promise<Generation> {
    const response = await fetch(path, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    })
    if (response.status === 409 || response.status === 422) {
      const error = await response.json()
      throw new GenerationRejected(error.code, error.message)
    }
    if (!response.ok) throw new Error('Generation unavailable')
    return response.json()
  }

  try {
    return await send()
  } catch (error) {
    if (signal.aborted || error instanceof GenerationRejected) throw error
    return send()
  }
}

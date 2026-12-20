import { stat } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import type { GenerationInput } from '../../../shared/generation.js'
import { ImageProvider, ProviderError } from './image-provider.js'

export class MockImageProvider extends ImageProvider {
  constructor(
    private readonly fixturePath: string,
    private readonly delayMs = 1800,
  ) {
    super()
  }

  async generate(input: GenerationInput, signal: AbortSignal) {
    await wait(this.delayMs, undefined, { signal })
    if (input.prompt.trim().toLowerCase() === 'fail') {
      throw new ProviderError('mock_failed', 'The mock provider rejected this prompt.')
    }
    const file = await stat(this.fixturePath)
    if (!file.isFile()) throw new Error('Invalid result fixture')
    return '/api/fixtures/result.png'
  }
}

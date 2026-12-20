import type { GenerationInput } from '../../../shared/generation.js'

/** Implementations return a readable image URL and never write to the database. */
export abstract class ImageProvider {
  abstract generate(input: GenerationInput, signal: AbortSignal): Promise<string>
}

/** Only deliberate, user-facing errors may expose the provider's message. */
export class ProviderError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

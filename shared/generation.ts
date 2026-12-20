// The form, request validator and history use the same vocabulary.
export const aspectRatios = ['1:1', '16:9', '9:16'] as const
export const styles = ['Photorealistic', 'Illustration', 'Cinematic'] as const

export type GenerationInput = {
  prompt: string
  aspectRatio: (typeof aspectRatios)[number]
  style: (typeof styles)[number]
}

export type GenerationError = { code: string; message: string }

type GenerationState =
  | { status: 'queued' | 'processing'; assetUrl: null; error: null }
  | { status: 'succeeded'; assetUrl: string; error: null }
  | { status: 'failed'; assetUrl: null; error: GenerationError }

export type Generation = GenerationInput &
  GenerationState & {
    id: number
    createdAt: string
    updatedAt: string
  }

export function isActive(item: Generation) {
  return item.status === 'queued' || item.status === 'processing'
}

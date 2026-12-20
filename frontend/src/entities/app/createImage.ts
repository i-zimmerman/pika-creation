import cover from '@/shared/assets/card.png'
import { createImagePath } from '@/shared/config/navigation'

export type CreationApp = {
  title: string
  model: string
  description: string
  cover: string
  to: string
}

export const createImage: CreationApp = {
  title: 'Create Image',
  model: 'Nano Banana',
  description: 'Generate an image from a prompt. Pick a ratio and style.',
  cover,
  to: createImagePath,
}

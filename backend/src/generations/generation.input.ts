import { UnprocessableEntityException } from '@nestjs/common'
import { z } from 'zod'
import { aspectRatios, styles, type GenerationInput } from '../../../shared/generation.js'

const request = z.strictObject({
  prompt: z.string().refine((text) => text.trim().length > 0, 'Enter a prompt.'),
  aspectRatio: z.enum(aspectRatios),
  style: z.enum(styles),
})

export function parseSubmission(
  body: unknown,
  key?: string,
): { input: GenerationInput; key?: string } {
  const input = request.safeParse(body)
  if (!input.success) {
    const issue = input.error.issues[0]!
    throw new UnprocessableEntityException({
      code: 'invalid_input',
      message: [issue.path.join('.'), issue.message].filter(Boolean).join(' — '),
    })
  }
  if (key !== undefined && !z.guid().safeParse(key).success) {
    throw new UnprocessableEntityException({
      code: 'invalid_input',
      message: 'Idempotency-Key must be a UUID.',
    })
  }
  return { input: input.data, key: key?.toLowerCase() }
}

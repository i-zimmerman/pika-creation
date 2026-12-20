import { readFile } from 'node:fs/promises'
import {
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common'
import type { Response } from 'express'
import { parseSubmission } from './generation.input.js'
import { GenerationService } from './generation.service.js'
import { GenerationStore, SubmissionConflict } from './generation.store.js'

@Controller('api')
export class GenerationController {
  constructor(
    @Inject(GenerationService) private readonly service: GenerationService,
    @Inject(GenerationStore) private readonly store: GenerationStore,
    @Inject('FIXTURE_PATH') private readonly fixturePath: string,
  ) {}

  @Get('generations')
  history() {
    return { items: this.store.history() }
  }

  @Post('generations')
  @HttpCode(202)
  async submit(
    @Body() body: unknown,
    @Headers('idempotency-key') requestKey: string | undefined,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { input, key } = parseSubmission(body, requestKey)
    try {
      const { item, created } = await this.service.submit(input, key)
      if (!created) response.status(200)
      return item
    } catch (error) {
      if (error instanceof SubmissionConflict) {
        throw new ConflictException({ code: error.code, message: error.message })
      }
      throw error
    }
  }

  @Get('fixtures/:filename')
  async fixture(@Param('filename') filename: string) {
    const missing = new NotFoundException({ code: 'not_found', message: 'Image not found.' })
    if (filename !== 'result.png') throw missing
    try {
      return new StreamableFile(await readFile(this.fixturePath), { type: 'image/png' })
    } catch {
      throw missing
    }
  }

  @Get('health')
  health() {
    this.store.health()
    return { status: 'ok', database: 'sqlite' }
  }
}

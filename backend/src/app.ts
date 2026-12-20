import 'reflect-metadata'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { Module } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { GenerationController } from './generations/generation.controller.js'
import { GenerationService } from './generations/generation.service.js'
import { GenerationStore } from './generations/generation.store.js'
import { localDatabase, resultImage } from './paths.js'
import { ImageProvider } from './providers/image-provider.js'
import { MockImageProvider } from './providers/mock-image-provider.js'

@Module({
  controllers: [GenerationController],
  providers: [GenerationService],
})
class AppModule {}

export type AppOptions = {
  databasePath?: string
  fixturePath?: string
  queueDelayMs?: number
  mockDelayMs?: number
  provider?: ImageProvider
}

export async function createApp(options: AppOptions = {}) {
  const databasePath = options.databasePath ?? (process.env.PIKA_DATABASE_PATH || localDatabase)
  const fixturePath = options.fixturePath ?? resultImage
  const provider = options.provider ?? new MockImageProvider(fixturePath, options.mockDelayMs)

  if (databasePath !== ':memory:') mkdirSync(dirname(databasePath), { recursive: true })
  const db = new DatabaseSync(databasePath)
  try {
    const store = new GenerationStore(db)
    store.initialize()
    const app = await NestFactory.create(
      {
        module: AppModule,
        providers: [
          { provide: GenerationStore, useValue: store },
          { provide: ImageProvider, useValue: provider },
          { provide: 'QUEUE_DELAY_MS', useValue: options.queueDelayMs ?? 900 },
          { provide: 'FIXTURE_PATH', useValue: fixturePath },
        ],
      },
      { logger: ['error', 'warn'], abortOnError: false },
    )
    await app.init()
    return app
  } catch (error) {
    db.close()
    throw error
  }
}

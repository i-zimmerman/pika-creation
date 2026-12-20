import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { Inject, Injectable, Logger, type OnModuleDestroy } from '@nestjs/common'
import type { GenerationInput } from '../../../shared/generation.js'
import { ImageProvider, ProviderError } from '../providers/image-provider.js'
import {
  GenerationStore,
  isSqliteLock,
  SubmissionConflict,
  type ActiveStatus,
  type NextState,
} from './generation.store.js'

@Injectable()
export class GenerationService implements OnModuleDestroy {
  private readonly log = new Logger(GenerationService.name)
  private readonly shutdown = new AbortController()
  private readonly tasks = new Map<number, Promise<void>>()

  constructor(
    @Inject(GenerationStore) private readonly store: GenerationStore,
    @Inject(ImageProvider) private readonly provider: ImageProvider,
    @Inject('QUEUE_DELAY_MS') private readonly queueDelayMs: number,
  ) {}

  async submit(input: GenerationInput, key: string = randomUUID()) {
    const result = await this.retryLocked(() => this.admit(input, key))
    const { id, status } = result.item

    // A replay may be the first request to reach this point after a lost commit reply.
    if (status === 'queued' && !this.tasks.has(id)) {
      const task = this.run(id, input)
        .catch(() => {
          if (!this.shutdown.signal.aborted) {
            this.log.error('Cannot persist generation ' + id + '. Restart after storage recovers.')
          }
        })
        .finally(() => this.tasks.delete(id))
      this.tasks.set(id, task)
    }
    return result
  }

  private admit(input: GenerationInput, key: string) {
    try {
      return this.store.submit(input, key)
    } catch (error) {
      if (error instanceof SubmissionConflict || isSqliteLock(error)) throw error
      // The insert might have committed before the error reached us.
      const saved = this.store.findByKey(key, input)
      if (!saved) throw error
      return { item: saved, created: false }
    }
  }

  private async run(id: number, input: GenerationInput) {
    const { signal } = this.shutdown
    await wait(this.queueDelayMs, undefined, { signal })
    const claimed = await this.transition(id, 'queued', { status: 'processing' })
    if (!claimed) return

    let assetUrl: string
    try {
      assetUrl = await this.provider.generate(input, signal)
    } catch (cause) {
      if (signal.aborted) return
      const error =
        cause instanceof ProviderError
          ? { code: cause.code, message: cause.message }
          : { code: 'provider_error', message: 'Image generation failed.' }
      await this.transition(id, 'processing', { status: 'failed', error })
      return
    }
    await this.transition(id, 'processing', { status: 'succeeded', assetUrl })
  }

  private async transition(id: number, expected: ActiveStatus, next: NextState) {
    try {
      return await this.retryLocked(() => this.store.transition(id, expected, next))
    } catch (error) {
      // The write may have committed. Retry the confirmation read independently.
      const status = await this.retryLocked(() => this.store.currentStatus(id))
      if (status === next.status) return true
      throw error
    }
  }

  // Retry just the SQLite statement or transaction. Never repeat a provider call.
  private async retryLocked<T>(operation: () => T): Promise<T> {
    const { signal } = this.shutdown
    const deadline = Date.now() + 15_000
    let delay = 50
    while (true) {
      signal.throwIfAborted()
      try {
        return operation()
      } catch (error) {
        if (!isSqliteLock(error) || Date.now() >= deadline) throw error
        await wait(delay, undefined, { signal })
        delay = Math.min(delay * 2, 500)
      }
    }
  }

  async onModuleDestroy() {
    this.shutdown.abort()
    await Promise.all(this.tasks.values())
  }
}

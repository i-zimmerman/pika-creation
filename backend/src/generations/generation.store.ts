import type { DatabaseSync, SQLOutputValue } from 'node:sqlite'
import type { Generation, GenerationInput, GenerationError } from '../../../shared/generation.js'

export type ActiveStatus = 'queued' | 'processing'
export type NextState =
  | { status: 'processing' }
  | { status: 'succeeded'; assetUrl: string }
  | { status: 'failed'; error: GenerationError }

const active = "status IN ('queued', 'processing')"

export class SubmissionConflict extends Error {
  constructor(readonly code: 'busy' | 'key_reused') {
    super(
      code === 'busy'
        ? 'A generation is already active.'
        : 'This request key has different inputs.',
    )
  }
}

export function isSqliteLock(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('errcode' in error)) return false
  if (typeof error.errcode !== 'number') return false
  // Extended SQLite result codes keep the primary code in the low byte.
  const code = error.errcode & 0xff
  return code === 5 || code === 6 // SQLITE_BUSY or SQLITE_LOCKED
}

function snapshot(row: Record<string, SQLOutputValue>): Generation {
  const inputs: GenerationInput = JSON.parse(String(row.inputs))
  const base = {
    ...inputs,
    id: Number(row.id),
    createdAt: String(row.created_at).replace(/\+00:00$/, 'Z'),
    updatedAt: String(row.updated_at).replace(/\+00:00$/, 'Z'),
  }
  switch (row.status) {
    case 'queued':
    case 'processing':
      return { ...base, status: row.status, assetUrl: null, error: null }
    case 'succeeded':
      return { ...base, status: row.status, assetUrl: String(row.asset_url), error: null }
    case 'failed':
      return { ...base, status: row.status, assetUrl: null, error: JSON.parse(String(row.error)) }
    default:
      throw new Error('Unknown generation status')
  }
}

export class GenerationStore {
  constructor(private readonly db: DatabaseSync) {
    // Let the service retry asynchronously instead of blocking the event loop.
    db.exec('PRAGMA busy_timeout = 0')
  }

  initialize(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS generations (
        id INTEGER PRIMARY KEY,
        request_key TEXT UNIQUE,
        inputs JSON NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('queued', 'processing', 'succeeded', 'failed')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        asset_url TEXT,
        error JSON
      );
      CREATE UNIQUE INDEX IF NOT EXISTS one_active_generation
        ON generations ((1)) WHERE ${active};
    `)
    // Only one API process owns this database. Its old tasks cannot survive a restart.
    this.db
      .prepare(
        `
      UPDATE generations SET status = 'failed', error = ?, updated_at = ?
      WHERE ${active}
    `,
      )
      .run(
        JSON.stringify({ code: 'server_restarted', message: 'The server restarted.' }),
        new Date().toISOString(),
      )
  }

  health(): void {
    this.db.prepare('SELECT 1').get()
  }

  onApplicationShutdown(): void {
    this.db.close()
  }

  history(): Generation[] {
    return this.db.prepare('SELECT * FROM generations ORDER BY id DESC').all().map(snapshot)
  }

  findByKey(key: string, input: GenerationInput): Generation | undefined {
    const row = this.db.prepare('SELECT * FROM generations WHERE request_key = ?').get(key)
    if (!row) return undefined
    const existing = snapshot(row)
    if (
      existing.prompt !== input.prompt ||
      existing.aspectRatio !== input.aspectRatio ||
      existing.style !== input.style
    ) {
      throw new SubmissionConflict('key_reused')
    }
    return existing
  }

  submit(input: GenerationInput, key: string): { item: Generation; created: boolean } {
    // Take the writer lock before checking either the action key or the active slot.
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = this.admit(input, key)
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      try {
        this.db.exec('ROLLBACK')
      } catch {
        // SQLite may already have ended the transaction. Preserve the original error.
      }
      throw error
    }
  }

  private admit(input: GenerationInput, key: string) {
    // A replay can recover an older action even while another job is running.
    const existing = this.findByKey(key, input)
    if (existing) return { item: existing, created: false }
    if (this.db.prepare(`SELECT 1 FROM generations WHERE ${active}`).get()) {
      throw new SubmissionConflict('busy')
    }

    const now = new Date().toISOString()
    const row = this.db
      .prepare(
        `
      INSERT INTO generations (request_key, inputs, status, created_at, updated_at)
      VALUES (?, ?, 'queued', ?, ?) RETURNING *
    `,
      )
      .get(key, JSON.stringify(input), now, now)
    if (!row) throw new Error('Missing inserted generation')
    return { item: snapshot(row), created: true }
  }

  currentStatus(id: number): Generation['status'] | undefined {
    const row = this.db.prepare('SELECT status FROM generations WHERE id = ?').get(id)
    return row?.status as Generation['status'] | undefined
  }

  transition(id: number, expected: ActiveStatus, next: NextState): boolean {
    const result = this.db
      .prepare(
        `
      UPDATE generations SET status = ?, asset_url = ?, error = ?, updated_at = ?
      WHERE id = ? AND status = ?
    `,
      )
      .run(
        next.status,
        next.status === 'succeeded' ? next.assetUrl : null,
        next.status === 'failed' ? JSON.stringify(next.error) : null,
        new Date().toISOString(),
        id,
        expected,
      )
    return result.changes === 1
  }
}

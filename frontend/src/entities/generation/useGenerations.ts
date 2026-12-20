import { useEffect, useRef, useState } from 'react'
import { awaitingNewRow, clearPending, markPending } from './pendingSubmission'
import { createGeneration, GenerationRejected, getHistory } from './api'
import { isActive, type Generation, type GenerationInput } from '@contract/generation'

/** Keep confirmed rows visible through outages. Only the server advances a generation. */
export function useGenerations() {
  const [items, setItems] = useState<Generation[] | null>(null)
  const [submittedId, setSubmittedId] = useState<number | null>(null)
  const [disconnected, setDisconnected] = useState(false)
  const [message, setMessage] = useState('')
  const [phase, setPhase] = useState<'idle' | 'sending' | 'checking'>('idle')
  const sending = phase === 'sending'
  const submission = useRef<AbortController | null>(null)

  useEffect(() => () => submission.current?.abort(), [])

  useEffect(() => {
    // A pending write owns the next snapshot. Discard reads started before it.
    if (sending) return
    const controller = new AbortController()
    let timer: number | undefined
    let reading = false

    async function refresh() {
      if (reading) return
      window.clearTimeout(timer)
      reading = true
      try {
        const rows = await getHistory(controller.signal)
        if (controller.signal.aborted || submission.current) return
        const pending = awaitingNewRow(rows[0]?.id ?? 0)
        setItems(rows)
        setPhase(pending ? 'checking' : 'idle')
        setDisconnected(false)
        if (pending || rows.some(isActive)) timer = window.setTimeout(refresh, 350)
      } catch {
        if (controller.signal.aborted || submission.current) return
        setDisconnected(true)
        timer = window.setTimeout(refresh, 2000)
      } finally {
        reading = false
      }
    }

    void refresh()
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
    }
  }, [sending])

  const active = items?.some(isActive) ?? false
  const blocked = !items || disconnected || phase !== 'idle' || active

  async function generate(input: GenerationInput) {
    if (blocked || submission.current || !input.prompt.trim()) return
    const controller = new AbortController()
    submission.current = controller
    setMessage('')
    setPhase('sending')
    markPending(items?.[0]?.id ?? 0)
    try {
      const result = await createGeneration(input, controller.signal)
      clearPending()
      setItems((previous) => [result, ...(previous ?? []).filter((row) => row.id !== result.id)])
      setSubmittedId(result.id)
      setPhase('idle')
    } catch (error) {
      // An accepted request may still be in flight. Read the server before unlocking.
      setPhase('checking')
      if (error instanceof GenerationRejected) {
        clearPending()
        setMessage(
          error.code === 'busy'
            ? 'Another generation started first. Your prompt was not submitted.'
            : error.message,
        )
      } else {
        setMessage('Could not confirm the request. Check your history before submitting again.')
      }
    } finally {
      submission.current = null
    }
  }

  return {
    items,
    submittedId,
    disconnected,
    message,
    blocked,
    generating: phase !== 'idle' || active,
    generate,
  }
}

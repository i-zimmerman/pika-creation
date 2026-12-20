// A reload can read history while the POST is still waiting for the SQLite writer.
// Remember only the last visible ID and a deadline. Never store or replay a prompt.
const marker = 'pika.pending-generation'

export function markPending(latestId: number) {
  try {
    // Cover an 8 s HTTP timeout and the next request’s 15 s SQLite retry window.
    const expiresAt = Date.now() + 30_000
    sessionStorage.setItem(marker, JSON.stringify({ latestId, expiresAt }))
  } catch {
    // Storage is optional in private or restricted browsing contexts.
  }
}

export function clearPending() {
  try {
    sessionStorage.removeItem(marker)
  } catch {
    // Storage may have been disabled after submission.
  }
}

export function awaitingNewRow(latestId: number) {
  try {
    const raw = sessionStorage.getItem(marker)
    if (!raw) return false
    const pending = JSON.parse(raw)
    if (latestId === pending.latestId && Date.now() < pending.expiresAt) return true
    clearPending()
  } catch {
    // Fall back to polling known active rows.
  }
  return false
}

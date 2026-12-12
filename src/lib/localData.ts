/** Helpers for the person's own data held in this browser. Used by "Download my data" and "Delete my data". */
export const STORAGE_PREFIX = 'mp.'

function storage(): Storage | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function listLocalKeys(): string[] {
  const s = storage()
  if (!s) return []
  const keys: string[] = []
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i)
    if (k && k.startsWith(STORAGE_PREFIX)) keys.push(k)
  }
  return keys.sort()
}

/** Everything we hold about the visitor on their own device, as a plain JSON-able object. */
export function exportLocalData(now: Date = new Date()): { app: string; exportedAt: string; note: string; data: Record<string, unknown> } {
  const s = storage()
  const data: Record<string, unknown> = {}
  for (const k of listLocalKeys()) {
    const raw = s!.getItem(k)
    try {
      data[k] = raw === null ? null : JSON.parse(raw)
    } catch {
      data[k] = raw
    }
  }
  return {
    app: 'MatchPulse AI',
    exportedAt: now.toISOString(),
    note: 'This file contains everything MatchPulse AI stores in this browser. It is not stored on any server.',
    data,
  }
}

let pendingNotice: string | null = null
/** Lets a message survive the app remount that follows deletion. */
export function setDeletionNotice(msg: string) {
  pendingNotice = msg
}
export function takeDeletionNotice(): string | null {
  const m = pendingNotice
  pendingNotice = null
  return m
}

/** Removes every MatchPulse AI key from this browser, including the privacy choice. Returns how many were removed. */
export function clearAllLocalData(): number {
  const s = storage()
  if (!s) return 0
  const keys = listLocalKeys()
  keys.forEach((k) => s.removeItem(k))
  return keys.length
}

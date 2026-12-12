export const pct = (p: number, digits = 0) => `${(p * 100).toFixed(digits)}%`
export const num = (n: number | null | undefined, digits = 2) => (n === null || n === undefined || !Number.isFinite(n) ? '—' : n.toFixed(digits))

export function fmtKickoff(iso: string, timeZone: string, opts: { dateOnly?: boolean; timeOnly?: boolean } = {}): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Time unavailable'
  const date = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone }).format(d)
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(d)
  if (opts.dateOnly) return date
  if (opts.timeOnly) return time
  return `${date}, ${time}`
}

/** "Today, 17:00" / "Tomorrow, 17:00" / "Sat 17 Oct, 17:00" — easier to scan than a bare date. */
export function fmtFriendly(iso: string, timeZone: string, now: Date = new Date()): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Time unavailable'
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(d)
  const key = dayKey(d, timeZone)
  const today = dayKey(now, timeZone)
  if (key === today) return `Today, ${time}`
  if (key === addDays(today, 1)) return `Tomorrow, ${time}`
  if (key === addDays(today, -1)) return `Yesterday, ${time}`
  return fmtKickoff(iso, timeZone)
}

/** Label for a yyyy-mm-dd key relative to today: "Today", "Tomorrow", or "Sat 17 Oct". */
export function friendlyDayLabel(key: string, today: string): string {
  if (key === today) return 'Today'
  if (key === addDays(today, 1)) return 'Tomorrow'
  if (key === addDays(today, -1)) return 'Yesterday'
  return fmtKickoff(`${key}T12:00:00Z`, 'UTC', { dateOnly: true })
}

/** yyyy-mm-dd of an instant in a time zone. */
export function dayKey(iso: string | Date, timeZone: string): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

export function addDays(key: string, delta: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + delta))
  return t.toISOString().slice(0, 10)
}

export function timeAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000))
  if (!Number.isFinite(s)) return 'unknown'
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} d ago`
}

export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

import type { Dataset, Match } from '@/domain/types'

const MIN = 60_000

export type Phase = 'first_half' | 'half_time' | 'second_half' | 'stoppage' | 'stale'

export interface MatchClock {
  /** Match minute, 0-90. */
  minute: number
  phase: Phase
  /** true when derived from kickoff time rather than supplied by the provider. */
  approximate: boolean
}

/**
 * Where is the match? Uses the provider's minute when it has one; otherwise estimates from
 * kickoff time (45 min + ~15 min interval + 45 min). Stoppage time and delays make this rough,
 * which is why it is always flagged `approximate`.
 */
export function matchClock(match: Pick<Match, 'kickoff' | 'minute'>, now: Date = new Date()): MatchClock | null {
  const kickoff = Date.parse(match.kickoff)
  if (!Number.isFinite(kickoff)) return null

  if (typeof match.minute === 'number') {
    const m = Math.min(match.minute, 90)
    return { minute: m, phase: match.minute > 90 ? 'stoppage' : match.minute <= 45 ? 'first_half' : 'second_half', approximate: false }
  }

  const elapsed = (now.getTime() - kickoff) / MIN
  if (elapsed < 0) return null
  if (elapsed <= 45) return { minute: Math.floor(elapsed), phase: 'first_half', approximate: true }
  if (elapsed <= 60) return { minute: 45, phase: 'half_time', approximate: true } // 45 + interval
  if (elapsed <= 105) return { minute: Math.min(90, Math.floor(45 + (elapsed - 60))), phase: elapsed >= 104 ? 'stoppage' : 'second_half', approximate: true }
  if (elapsed <= 135) return { minute: 90, phase: 'stoppage', approximate: true }
  return { minute: 90, phase: 'stale', approximate: true } // should be over: the data is probably out of date
}

export function phaseLabel(c: MatchClock): string {
  const m = `${c.approximate ? '~' : ''}${c.minute}′`
  switch (c.phase) {
    case 'half_time':
      return 'Around half-time'
    case 'stoppage':
      return c.minute >= 90 ? `${c.approximate ? '~' : ''}90′+` : m
    case 'stale':
      return 'Should be over'
    default:
      return m
  }
}

/** Matches that need frequent refreshing: in play, or due to have started in the last 3 hours. */
export function needsLiveRefresh(dataset: Dataset, now: Date = new Date()): boolean {
  if (dataset.mode !== 'live') return false
  const t = now.getTime()
  return dataset.matches.some((m) => {
    if (m.status === 'live') return true
    if (m.status !== 'scheduled') return false
    const k = Date.parse(m.kickoff)
    return Number.isFinite(k) && k <= t + 5 * MIN && k >= t - 3 * 60 * MIN
  })
}

/**
 * Scheduled matches whose kickoff has passed (within 3 hours) but which the provider has not yet reported as live.
 * Shown honestly on the Live Scores screen rather than guessed at.
 */
export function startedButNotReported(dataset: Dataset, now: Date = new Date()): Match[] {
  const t = now.getTime()
  return dataset.matches.filter((m) => {
    if (m.status !== 'scheduled') return false
    const k = Date.parse(m.kickoff)
    return Number.isFinite(k) && k <= t && k >= t - 3 * 60 * MIN
  })
}

/**
 * Merge a live overlay into a dataset: only status, score, minute and timestamp of matches we
 * already know are updated. Unknown matches/competitions are ignored. Pure (no mutation).
 */
export function applyLiveOverlay(dataset: Dataset, overlay: { fetchedAt: string; matches: Match[] }): Dataset {
  const incoming = new Map(overlay.matches.map((m) => [m.id, m]))
  let changed = false
  const matches = dataset.matches.map((m) => {
    const o = incoming.get(m.id)
    if (!o) return m
    // Never move a finished match back to an earlier state, or drop a verified score.
    if (m.status === 'finished' && o.status !== 'finished') return m
    const same = o.status === m.status && o.score?.home === m.score?.home && o.score?.away === m.score?.away && o.minute === m.minute && o.kickoff === m.kickoff
    if (same) return m
    changed = true
    return { ...m, status: o.status, score: o.score, minute: o.minute, kickoff: o.kickoff, updatedAt: o.updatedAt }
  })
  if (!changed) return { ...dataset, liveUpdatedAt: overlay.fetchedAt }
  return { ...dataset, matches, liveUpdatedAt: overlay.fetchedAt }
}

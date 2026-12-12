import { describe, expect, it } from 'vitest'
import { applyLiveOverlay, matchClock, needsLiveRefresh, phaseLabel, startedButNotReported } from './live'
import { buildDemoDataset } from '@/data/demo'
import type { Dataset, Match } from '@/domain/types'

const K = '2026-10-13T15:00:00Z'
const at = (mins: number) => new Date(Date.parse(K) + mins * 60_000)

describe('matchClock', () => {
  it('estimates the minute from kickoff, flags it approximate, and handles the interval', () => {
    expect(matchClock({ kickoff: K }, at(-5))).toBeNull() // not started
    expect(matchClock({ kickoff: K }, at(20))).toMatchObject({ minute: 20, phase: 'first_half', approximate: true })
    expect(matchClock({ kickoff: K }, at(52))).toMatchObject({ minute: 45, phase: 'half_time' })
    expect(matchClock({ kickoff: K }, at(80))).toMatchObject({ minute: 65, phase: 'second_half' })
    expect(matchClock({ kickoff: K }, at(108))).toMatchObject({ minute: 90, phase: 'stoppage' })
    expect(matchClock({ kickoff: K }, at(200))).toMatchObject({ phase: 'stale' })
  })

  it('prefers the provider minute when supplied, and says so', () => {
    const c = matchClock({ kickoff: K, minute: 37 }, at(80))!
    expect(c).toMatchObject({ minute: 37, approximate: false })
    expect(phaseLabel(c)).toBe('37′')
    expect(phaseLabel(matchClock({ kickoff: K }, at(30))!)).toBe('~30′')
  })

  it('returns null for an unusable kickoff', () => {
    expect(matchClock({ kickoff: 'nope' })).toBeNull()
  })
})

describe('live refresh', () => {
  const base: Dataset = { ...buildDemoDataset(new Date('2026-10-13T12:00:00Z')), mode: 'live', source: 'football-data.org' }
  const target = base.matches.find((m) => m.status === 'scheduled')!
  const live = (m: Match, extra: Partial<Match> = {}): Match => ({ ...m, status: 'live', score: { home: 1, away: 0 }, updatedAt: '2026-10-13T16:00:00Z', ...extra })

  it('only polls when a match is live or due to have started', () => {
    expect(needsLiveRefresh({ ...base, matches: [target] }, new Date(Date.parse(target.kickoff) - 6 * 3_600_000))).toBe(false)
    expect(needsLiveRefresh({ ...base, matches: [target] }, new Date(Date.parse(target.kickoff) + 30 * 60_000))).toBe(true)
    expect(needsLiveRefresh({ ...base, matches: [target] }, new Date(Date.parse(target.kickoff) + 5 * 3_600_000))).toBe(false)
    expect(needsLiveRefresh({ ...base, matches: [live(target)] }, new Date('2020-01-01'))).toBe(true)
    expect(needsLiveRefresh({ ...base, mode: 'demo', matches: [live(target)] })).toBe(false)
  })

  it('lists matches that have passed kickoff but are not yet reported live', () => {
    const now = new Date(Date.parse(target.kickoff) + 40 * 60_000)
    expect(startedButNotReported({ ...base, matches: [target] }, now)).toHaveLength(1)
    expect(startedButNotReported({ ...base, matches: [live(target)] }, now)).toHaveLength(0) // already reported live
    expect(startedButNotReported({ ...base, matches: [target] }, new Date(Date.parse(target.kickoff) - 60_000))).toHaveLength(0) // not started
    expect(startedButNotReported({ ...base, matches: [target] }, new Date(Date.parse(target.kickoff) + 5 * 3_600_000))).toHaveLength(0) // too old to guess
  })

  it('merges status and score into known matches without mutating or inventing matches', () => {
    const ds = { ...base, matches: [target] }
    const unknown = { ...live(target), id: 'not-in-dataset' }
    const out = applyLiveOverlay(ds, { fetchedAt: '2026-10-13T16:00:00Z', matches: [live(target, { minute: 33 }), unknown] })
    expect(out.matches).toHaveLength(1)
    expect(out.matches[0]).toMatchObject({ status: 'live', score: { home: 1, away: 0 }, minute: 33 })
    expect(out.liveUpdatedAt).toBe('2026-10-13T16:00:00Z')
    expect(ds.matches[0].status).toBe('scheduled') // original untouched
  })

  it('never reverts a finished match or drops its verified score', () => {
    const fin: Match = { ...target, status: 'finished', score: { home: 2, away: 2 } }
    const out = applyLiveOverlay({ ...base, matches: [fin] }, { fetchedAt: 'x', matches: [live(fin, { score: { home: 1, away: 1 } })] })
    expect(out.matches[0]).toMatchObject({ status: 'finished', score: { home: 2, away: 2 } })
  })
})

describe('demo data is never live', () => {
  it('contains no in-play matches and every match is labelled as demo', () => {
    const d = buildDemoDataset(new Date())
    expect(d.mode).toBe('demo')
    expect(d.matches.some((m) => m.status === 'live')).toBe(false)
    expect(d.matches.every((m) => m.source === 'demo')).toBe(true)
    expect(d.stats).toHaveLength(0) // no invented statistics either
  })
})

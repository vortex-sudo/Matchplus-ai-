import { buildDemoDataset } from '@/data/demo'
import type { Dataset, Match } from '@/domain/types'

const DAY = 86_400_000

/**
 * Deterministic test data with real fixtures TODAY (local time), so UI tests don't depend on the weekday they run.
 * 12 fixtures today (6 in each of two competitions) and 4 more three days later. All earlier history is kept, so
 * form, goals and head-to-head all have data.
 */
export function datasetWithToday(): Dataset {
  const base = buildDemoDataset(new Date())
  const finished = base.matches.filter((m) => m.status === 'finished')
  const sched = base.matches.filter((m) => m.status === 'scheduled')
  const noon = new Date()
  noon.setHours(12, 0, 0, 0)
  const at = (offsetMs: number) => new Date(noon.getTime() + offsetMs).toISOString()

  const prem = sched.filter((m) => m.competitionId === 'demo-prem').slice(0, 6)
  const champ = sched.filter((m) => m.competitionId === 'demo-champ').slice(0, 6)
  const today: Match[] = [...prem, ...champ].map((m, i) => ({ ...m, kickoff: at(i * 60_000) }))
  const used = new Set(today.map((m) => m.id))
  const later: Match[] = sched.filter((m) => !used.has(m.id)).slice(0, 4).map((m, i) => ({ ...m, id: `${m.id}-later`, kickoff: at(3 * DAY + i * 60_000) }))

  return { ...base, matches: [...finished, ...today, ...later].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)) }
}

export const TODAY_COUNT = 12
export const LATER_COUNT = 4

/**
 * Deterministic data with exactly `count` real, upcoming fixtures spread over `spanDays` days starting today, so tests can
 * ask for 5, 10, 20 or 40 fixtures and know precisely how many exist. All earlier history is kept, so every team has
 * enough results for the model to produce an estimate. `firstDay` = 1 keeps every fixture safely in the future, whatever
 * time of day the tests run.
 */
export function datasetWithFixtures(count: number, spanDays = 20, firstDay = 0): Dataset {
  const base = buildDemoDataset(new Date())
  const finished = base.matches.filter((m) => m.status === 'finished')
  const sched = base.matches.filter((m) => m.status === 'scheduled')
  const noon = new Date()
  noon.setHours(12, 0, 0, 0)
  const upcoming: Match[] = Array.from({ length: count }, (_, i) => {
    const src = sched[i % sched.length]
    const day = firstDay + Math.floor((i * spanDays) / Math.max(1, count))
    return { ...src, id: `many-${i}`, kickoff: new Date(noon.getTime() + day * DAY + i * 60_000).toISOString() }
  })
  return { ...base, matches: [...finished, ...upcoming].sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)) }
}

/** The same dataset with provider 1X2 odds attached to the given matches (test data only; the real app never invents odds). */
export function withOdds(ds: Dataset, matchIds: string[], prices = { home: 2.1, draw: 3.4, away: 3.6 }): Dataset {
  const retrievedAt = new Date().toISOString()
  return {
    ...ds,
    oddsStatus: 'available',
    odds: matchIds.map((matchId) => ({ matchId, market: 'Match result (1X2)' as const, ...prices, source: 'football-data.org', retrievedAt })),
  }
}

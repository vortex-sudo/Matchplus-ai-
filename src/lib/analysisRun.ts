import type { Dataset, ForecastOutcome, Match, OutcomeProbs } from '@/domain/types'
import { forecastMatch } from '@/engine/model'
import { compareWithMarket, differenceFromMarket, pickOdds, type MarketComparison } from '@/engine/odds'

export interface AnalysisRow {
  match: Match
  homeName: string
  awayName: string
  competitionName: string
  /** The independent model estimate, or the honest reason there isn't one. */
  forecast: ForecastOutcome
  /** Market-implied probabilities, when the provider supplied valid odds. */
  market: MarketComparison | null
  /** Model minus margin-adjusted market, in percentage points, when both exist. */
  difference: OutcomeProbs | null
  /** Everything to be careful about for this fixture. */
  notes: string[]
}

export interface AnalysisRun {
  ranAt: string
  /** When the underlying data was retrieved from the provider. */
  dataFetchedAt: string
  dataMode: Dataset['mode']
  oddsStatus: Dataset['oddsStatus']
  requested: number
  rows: AnalysisRow[]
  /** Selected ids that could not be analysed, with the reason. */
  skipped: { matchId: string; reason: string }[]
}

/**
 * Analyse the selected fixtures. Every row is computed from that fixture's own history and odds:
 * nothing is hard-coded, random, or copied between matches, and a fixture with too little data gets "not enough data"
 * rather than an invented number.
 */
export function analyseFixtures(selectedIds: string[], dataset: Dataset, now: Date = new Date()): AnalysisRun {
  const byId = new Map(dataset.matches.map((m) => [m.id, m]))
  const team = new Map(dataset.teams.map((t) => [t.id, t.name]))
  const comp = new Map(dataset.competitions.map((c) => [c.id, c.name]))
  const unique = Array.from(new Set(selectedIds))
  const rows: AnalysisRow[] = []
  const skipped: AnalysisRun['skipped'] = []

  for (const id of unique) {
    const match = byId.get(id)
    if (!match) {
      skipped.push({ matchId: id, reason: 'This fixture is no longer in the data source.' })
      continue
    }
    if (match.status === 'postponed' || match.status === 'cancelled') {
      skipped.push({ matchId: id, reason: `This match is ${match.status}.` })
      continue
    }
    const forecast = forecastMatch(match, dataset, { now })
    const market = compareWithMarket(pickOdds(dataset, match.id), { now, kickoff: match.kickoff, status: match.status })
    const difference = forecast.available && market ? differenceFromMarket(forecast.outcome, market) : null

    const notes: string[] = []
    if (!forecast.available) notes.push(forecast.reason)
    else for (const w of forecast.warnings) if (w.code !== 'NO_TEAM_NEWS' && w.code !== 'NO_XG') notes.push(w.message)
    if (match.status !== 'scheduled') notes.push('This match has already started, so the estimate is recomputed from information available before kickoff and is not saved to the track record.')
    if (market) notes.push(...market.warnings)
    if (!market) {
      notes.push(
        dataset.oddsStatus === 'not_in_plan'
          ? "Market odds aren't included in the current data plan, so there is nothing to compare with."
          : dataset.mode === 'demo'
            ? 'Demo data has no market odds, and none are invented.'
            : 'The data provider supplied no odds for this match.',
      )
    }
    if (forecast.available && market) notes.push('A difference between the model and the market only shows two estimates disagreeing. Neither is automatically right, and it is not a tip.')

    rows.push({
      match,
      homeName: team.get(match.homeTeamId) ?? 'Unknown team',
      awayName: team.get(match.awayTeamId) ?? 'Unknown team',
      competitionName: comp.get(match.competitionId) ?? 'Unknown competition',
      forecast,
      market,
      difference,
      notes,
    })
  }

  return { ranAt: now.toISOString(), dataFetchedAt: dataset.fetchedAt, dataMode: dataset.mode, oddsStatus: dataset.oddsStatus, requested: unique.length, rows, skipped }
}

export type SortKey = 'kickoff' | 'home' | 'completeness' | 'gap'
export type SortDir = 'asc' | 'desc'

/** Largest absolute model-vs-market difference across the three outcomes (percentage points). */
export function largestGap(d: OutcomeProbs | null): { outcome: 'home' | 'draw' | 'away'; points: number } | null {
  if (!d) return null
  const best = (['home', 'draw', 'away'] as const).reduce((b, k) => (Math.abs(d[k]) > Math.abs(d[b]) ? k : b), 'home' as 'home' | 'draw' | 'away')
  return { outcome: best, points: d[best] }
}

/** Stable sort. Rows with no value for the chosen key always go last, whichever the direction. */
export function sortRows(rows: AnalysisRow[], key: SortKey, dir: SortDir): AnalysisRow[] {
  const value = (r: AnalysisRow): number | null => {
    switch (key) {
      case 'kickoff':
        return Date.parse(r.match.kickoff)
      case 'home':
        return r.forecast.available ? r.forecast.outcome.home : null
      case 'completeness':
        return r.forecast.available ? r.forecast.dataCompleteness : null
      case 'gap': {
        const g = largestGap(r.difference)
        return g ? Math.abs(g.points) : null
      }
    }
  }
  const sign = dir === 'asc' ? 1 : -1
  return rows
    .map((r, i) => ({ r, i, v: value(r) }))
    .sort((a, b) => {
      if (a.v === null && b.v === null) return a.i - b.i
      if (a.v === null) return 1
      if (b.v === null) return -1
      return a.v === b.v ? a.i - b.i : sign * (a.v - b.v)
    })
    .map((x) => x.r)
}

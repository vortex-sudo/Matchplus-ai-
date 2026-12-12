import type { Dataset, ForecastResult, Match, SavedForecast } from '@/domain/types'
import { evaluateForecast } from './evaluation'
import { forecastMatch } from './model'

export function toSavedForecast(
  f: ForecastResult,
  match: Match,
  names: { home: string; away: string },
  mode: 'demo' | 'live',
  kind: SavedForecast['kind'] = 'saved',
): SavedForecast {
  return {
    id: `${match.id}::${f.modelVersion}::${f.createdAt}`,
    matchId: match.id,
    competitionId: match.competitionId,
    homeTeamName: names.home,
    awayTeamName: names.away,
    kickoff: match.kickoff,
    createdAt: f.createdAt,
    modelVersion: f.modelVersion,
    outcome: { ...f.outcome },
    expectedGoals: { ...f.expectedGoals },
    dataCompleteness: f.dataCompleteness,
    quality: f.quality,
    inputAsOf: f.inputs.asOf,
    inputFetchedAt: f.inputs.dataFetchedAt,
    inputMatchCount: f.inputs.leagueMatches,
    mode,
    kind,
  }
}

export type SaveResult = { saved: true; list: SavedForecast[] } | { saved: false; reason: string; list: SavedForecast[] }

/**
 * Preserve a pre-match forecast. Refuses: matches already kicked off / finished, and a second
 * forecast for the same match + model version (the original is never replaced).
 */
export function saveForecast(list: SavedForecast[], candidate: SavedForecast, now: Date = new Date()): SaveResult {
  if (Date.parse(candidate.kickoff) <= now.getTime()) {
    return { saved: false, reason: 'This match has already kicked off, so a pre-match forecast can no longer be saved.', list }
  }
  if (list.some((f) => f.matchId === candidate.matchId && f.modelVersion === candidate.modelVersion && f.kind === 'saved')) {
    return { saved: false, reason: 'A forecast for this match and model version is already saved. The original is preserved.', list }
  }
  return { saved: true, list: [...list, candidate] }
}

/**
 * Attach evaluations exactly once, only for matches with a verified final score, and only for
 * forecasts that were created before kickoff. Existing evaluations are never recomputed.
 */
export function evaluatePending(list: SavedForecast[], dataset: Dataset, now: Date = new Date()): SavedForecast[] {
  const byId = new Map(dataset.matches.map((m) => [m.id, m]))
  let changed = false
  const next = list.map((f) => {
    if (f.evaluation) return f
    const m = byId.get(f.matchId)
    if (!m || m.status !== 'finished' || !m.score) return f
    if (Date.parse(f.createdAt) > Date.parse(f.kickoff)) return f // not a genuine pre-match forecast
    changed = true
    return { ...f, evaluation: evaluateForecast(f, m.score, now) }
  })
  return changed ? next : list
}

/** Re-forecast finished matches using only data from before each kickoff. Labelled 'backtest'. */
export function backtest(dataset: Dataset, opts: { competitionId?: string; limit?: number } = {}): SavedForecast[] {
  const names = new Map(dataset.teams.map((t) => [t.id, t.name]))
  const out: SavedForecast[] = []
  const finished = dataset.matches
    .filter((m) => m.status === 'finished' && m.score && (!opts.competitionId || m.competitionId === opts.competitionId))
    .sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff))
    .slice(0, opts.limit ?? 150)
  for (const m of finished) {
    const f = forecastMatch(m, dataset, { now: new Date(m.kickoff) })
    if (!f.available) continue
    const saved = toSavedForecast(f, m, { home: names.get(m.homeTeamId) ?? m.homeTeamId, away: names.get(m.awayTeamId) ?? m.awayTeamId }, dataset.mode, 'backtest')
    out.push({ ...saved, evaluation: evaluateForecast(saved, m.score!, new Date(m.kickoff)) })
  }
  return out
}

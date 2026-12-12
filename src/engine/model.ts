import type { Dataset, ForecastOutcome, ForecastWarning, Match, DataQuality } from '@/domain/types'
import { outcomeFromGrid, scoreGrid } from './poisson'

export const MODEL_VERSION = 'poisson-baseline-1.1'

export interface ModelOptions {
  /** Half-life of the exponential time weighting, in days. */
  halfLifeDays: number
  /** Only matches this many days before kickoff are considered. */
  windowDays: number
  /** Pseudo-matches of league-average performance blended into each team's strength. */
  shrinkage: number
  /** Minimum finished matches per team required to emit any forecast. */
  minTeamMatches: number
  minLeagueMatches: number
  /** Dixon-Coles low-score dependence parameter. */
  rho: number
  /** "Now" for staleness checks; injected so results are reproducible. */
  now: Date
}

export const DEFAULT_OPTIONS: Omit<ModelOptions, 'now'> = {
  halfLifeDays: 90,
  windowDays: 365,
  shrinkage: 4,
  minTeamMatches: 3,
  minLeagueMatches: 20,
  rho: -0.05,
}

const DAY = 86_400_000

interface Played {
  match: Match
  weight: number
}

function playedBefore(dataset: Dataset, asOf: number, opts: ModelOptions): Played[] {
  const out: Played[] = []
  for (const m of dataset.matches) {
    if (m.status !== 'finished' || !m.score) continue
    const t = Date.parse(m.kickoff)
    if (!Number.isFinite(t) || t >= asOf) continue // strictly before: no leakage
    const ageDays = (asOf - t) / DAY
    if (ageDays > opts.windowDays) continue
    out.push({ match: m, weight: Math.pow(0.5, ageDays / opts.halfLifeDays) })
  }
  return out
}

/**
 * Baseline Poisson forecast. Uses ONLY finished matches that kicked off strictly before the
 * target match, so re-running it for a historical fixture reproduces what was knowable then.
 */
export function forecastMatch(target: Match, dataset: Dataset, partial: Partial<ModelOptions> = {}): ForecastOutcome {
  const opts: ModelOptions = { ...DEFAULT_OPTIONS, now: new Date(), ...partial }
  const asOf = Date.parse(target.kickoff)
  const warnings: ForecastWarning[] = []

  if (!Number.isFinite(asOf)) {
    return { available: false, matchId: target.id, reason: 'The match has no valid kickoff time.', warnings }
  }

  const pool = playedBefore(dataset, asOf, opts).filter((p) => p.match.competitionId === target.competitionId)
  const leagueN = pool.length
  if (leagueN < opts.minLeagueMatches) {
    return {
      available: false,
      matchId: target.id,
      reason: `Only ${leagueN} completed matches are available for this competition (minimum ${opts.minLeagueMatches}). A forecast would not be meaningful.`,
      warnings,
    }
  }

  // League scoring environment (time-weighted).
  let wSum = 0
  let hSum = 0
  let aSum = 0
  for (const p of pool) {
    wSum += p.weight
    hSum += p.weight * p.match.score!.home
    aSum += p.weight * p.match.score!.away
  }
  const avgHome = hSum / wSum
  const avgAway = aSum / wSum
  if (!(avgHome > 0) || !(avgAway > 0)) {
    return { available: false, matchId: target.id, reason: 'League scoring averages are degenerate.', warnings }
  }

  const strengthOf = (teamId: string) => {
    let w = 0
    let att = 0
    let def = 0
    let n = 0
    let homeN = 0
    let awayN = 0
    for (const p of pool) {
      const m = p.match
      const isHome = m.homeTeamId === teamId
      const isAway = m.awayTeamId === teamId
      if (!isHome && !isAway) continue
      n++
      if (isHome) homeN++
      else awayN++
      const scored = isHome ? m.score!.home : m.score!.away
      const conceded = isHome ? m.score!.away : m.score!.home
      // Normalise by what an average side scores/concedes in that venue role.
      const refScored = isHome ? avgHome : avgAway
      const refConceded = isHome ? avgAway : avgHome
      w += p.weight
      att += p.weight * (scored / refScored)
      def += p.weight * (conceded / refConceded)
    }
    const k = opts.shrinkage
    return {
      n,
      homeN,
      awayN,
      attack: (att + k) / (w + k),
      defence: (def + k) / (w + k),
    }
  }

  const home = strengthOf(target.homeTeamId)
  const away = strengthOf(target.awayTeamId)

  for (const [side, s] of [['home', home], ['away', away]] as const) {
    if (s.n < opts.minTeamMatches) {
      return {
        available: false,
        matchId: target.id,
        reason: `The ${side} team has only ${s.n} completed match(es) in the last ${opts.windowDays} days (minimum ${opts.minTeamMatches}). A forecast would not be meaningful.`,
        warnings,
      }
    }
  }

  const lambdaHome = avgHome * home.attack * away.defence
  const lambdaAway = avgAway * away.attack * home.defence
  const grid = scoreGrid(lambdaHome, lambdaAway, 10, opts.rho)
  const outcome = outcomeFromGrid(grid)

  // ---- data quality / warnings ----
  const minN = Math.min(home.n, away.n)
  if (minN < 8) warnings.push({ code: 'SMALL_SAMPLE', message: `Small sample: ${home.n} matches for the home team and ${away.n} for the away team. Strengths are shrunk toward the league average.` })
  if (home.homeN < 3 || away.awayN < 3) warnings.push({ code: 'NO_HOME_AWAY_SPLIT', message: 'Too few home/away-specific matches to measure venue effects; league-wide home advantage is used instead.' })
  const latest = pool.reduce((m, p) => Math.max(m, Date.parse(p.match.kickoff)), 0)
  if (opts.now.getTime() - latest > 21 * DAY && target.status === 'scheduled') {
    warnings.push({ code: 'STALE_DATA', message: 'The most recent completed match in this competition is more than 3 weeks old.' })
  }
  const hasXg = dataset.stats.some((s) => s.xg !== undefined && (s.teamId === target.homeTeamId || s.teamId === target.awayTeamId))
  if (!hasXg) warnings.push({ code: 'NO_XG', message: 'No expected-goals data is available; the model uses actual goals only.' })
  warnings.push({ code: 'NO_TEAM_NEWS', message: 'Injuries, suspensions and line-ups are not used. Verified team news is not connected.' })
  if (dataset.mode === 'demo') warnings.push({ code: 'DEMO_DATA', message: 'Forecast is built from simulated demo data and says nothing about real football.' })

  const leagueScore = Math.min(1, leagueN / 60)
  const teamScore = Math.min(1, minN / 12)
  const dataCompleteness = Math.round((0.7 * teamScore + 0.3 * leagueScore) * 100) / 100
  const quality: DataQuality = dataCompleteness < 0.35 ? 'low' : dataCompleteness < 0.65 ? 'moderate' : 'good'


  return {
    available: true,
    modelVersion: MODEL_VERSION,
    createdAt: opts.now.toISOString(),
    matchId: target.id,
    expectedGoals: { home: lambdaHome, away: lambdaAway },
    outcome,
    strengths: {
      homeAttack: home.attack,
      homeDefence: home.defence,
      awayAttack: away.attack,
      awayDefence: away.defence,
      homeAdvantage: avgHome / avgAway,
    },
    dataCompleteness,
    quality,
    warnings,
    inputs: {
      homeMatches: home.n,
      awayMatches: away.n,
      leagueMatches: leagueN,
      leagueAvgHomeGoals: avgHome,
      leagueAvgAwayGoals: avgAway,
      latestResultAt: latest ? new Date(latest).toISOString() : null,
      asOf: target.kickoff,
      dataFetchedAt: dataset.fetchedAt,
    },
  }
}

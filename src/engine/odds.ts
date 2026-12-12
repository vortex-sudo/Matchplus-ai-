import type { Dataset, OddsSnapshot, OutcomeProbs } from '@/domain/types'
import { timeAgo } from '@/lib/util'

/** Odds older than this at the time of viewing are flagged as possibly out of date. */
export const ODDS_STALE_MS = 24 * 3_600_000

/** Raw implied probability of decimal odds O: P = 1 / O. */
export function impliedProbability(decimal: number): number {
  if (!Number.isFinite(decimal) || decimal <= 1) throw new RangeError('Decimal odds must be a finite number greater than 1')
  return 1 / decimal
}

/** Raw implied probability as a percentage: 100 / O. */
export function impliedPercent(decimal: number): number {
  return 100 * impliedProbability(decimal)
}

export function isValidOdds(o: Pick<OddsSnapshot, 'home' | 'draw' | 'away'>): boolean {
  return [o.home, o.draw, o.away].every((x) => Number.isFinite(x) && x > 1)
}

export interface MarketComparison {
  market: OddsSnapshot['market']
  source: string
  bookmaker?: string
  retrievedAt: string
  providerUpdatedAt?: string
  /** The decimal odds exactly as supplied. */
  decimal: OutcomeProbs
  /** 1 / decimal odds for each outcome. Includes the bookmaker's margin, so these add up to MORE than 1. */
  rawImplied: OutcomeProbs
  /** Sum of the three raw implied probabilities (e.g. 1.052). */
  aggregate: number
  /** The bookmaker margin ("overround"): aggregate - 1. */
  margin: number
  /** Raw implied probabilities rescaled to sum to 1 (proportional margin removal; one common convention, not "the truth"). */
  marginAdjusted: OutcomeProbs
  /** Things to be careful about when comparing with a model estimate. */
  warnings: string[]
}

/** The most recently retrieved odds for a match, if the provider supplied any. Never invents odds. */
export function pickOdds(dataset: Pick<Dataset, 'odds'>, matchId: string): OddsSnapshot | undefined {
  return dataset.odds.filter((o) => o.matchId === matchId && isValidOdds(o)).sort((a, b) => Date.parse(b.retrievedAt) - Date.parse(a.retrievedAt))[0]
}

/**
 * Convert one 1X2 odds snapshot into implied probabilities. Returns null when the odds are missing or invalid.
 * `ctx` lets the caller flag timestamp problems (stale odds, match already started).
 */
export function compareWithMarket(odds: OddsSnapshot | undefined, ctx: { now?: Date; kickoff?: string; status?: string } = {}): MarketComparison | null {
  if (!odds || !isValidOdds(odds)) return null
  const raw = { home: impliedProbability(odds.home), draw: impliedProbability(odds.draw), away: impliedProbability(odds.away) }
  const aggregate = raw.home + raw.draw + raw.away
  const now = (ctx.now ?? new Date()).getTime()
  const warnings: string[] = []

  const retrieved = Date.parse(odds.retrievedAt)
  const started = ctx.status === 'live' || ctx.status === 'finished' || (ctx.kickoff !== undefined && Date.parse(ctx.kickoff) <= now)
  if (started) warnings.push('This match has started, so these odds may have been retrieved before kickoff or may be in-play prices. Do not compare them with a pre-match estimate without care.')
  else if (Number.isFinite(retrieved) && now - retrieved > ODDS_STALE_MS) warnings.push(`These odds were retrieved ${timeAgo(odds.retrievedAt, now)} and may have moved since.`)
  if (!odds.providerUpdatedAt) warnings.push("The provider does not say when these odds were last changed, so only the time we retrieved them is known.")

  return {
    market: odds.market,
    source: odds.source,
    bookmaker: odds.bookmaker,
    retrievedAt: odds.retrievedAt,
    providerUpdatedAt: odds.providerUpdatedAt,
    decimal: { home: odds.home, draw: odds.draw, away: odds.away },
    rawImplied: raw,
    aggregate,
    margin: aggregate - 1,
    marginAdjusted: { home: raw.home / aggregate, draw: raw.draw / aggregate, away: raw.away / aggregate },
    warnings,
  }
}

/**
 * Model estimate minus margin-adjusted market probability, in percentage points, per outcome.
 * A difference is information about two different estimates disagreeing; it is not evidence of value or profit.
 */
export function differenceFromMarket(model: OutcomeProbs, market: MarketComparison): OutcomeProbs {
  return {
    home: (model.home - market.marginAdjusted.home) * 100,
    draw: (model.draw - market.marginAdjusted.draw) * 100,
    away: (model.away - market.marginAdjusted.away) * 100,
  }
}

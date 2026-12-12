import type { ForecastEvaluation, OutcomeProbs, SavedForecast, Score } from '@/domain/types'

export const EVALUATION_VERSION = 'eval-1'

export type Outcome = 'home' | 'draw' | 'away'

export function actualOutcome(score: Score): Outcome {
  if (score.home > score.away) return 'home'
  if (score.home < score.away) return 'away'
  return 'draw'
}

/** Multi-class Brier score (sum of squared errors over the 3 outcomes). Range 0..2, lower is better. */
export function brierScore(p: OutcomeProbs, actual: Outcome): number {
  return (['home', 'draw', 'away'] as const).reduce((s, k) => s + (p[k] - (k === actual ? 1 : 0)) ** 2, 0)
}

/** Natural-log loss for the realised outcome. Probabilities are clamped to avoid -Infinity. */
export function logLoss(p: OutcomeProbs, actual: Outcome): number {
  return -Math.log(Math.min(1 - 1e-15, Math.max(1e-15, p[actual])))
}

export function predictedClass(p: OutcomeProbs): Outcome {
  return (['home', 'draw', 'away'] as const).reduce((best, k) => (p[k] > p[best] ? k : best), 'home' as Outcome)
}

/**
 * Evaluate a saved forecast against a VERIFIED final score. Pure: it never mutates the
 * stored pre-match probabilities, it only returns the evaluation record to attach once.
 */
export function evaluateForecast(f: SavedForecast, finalScore: Score, now: Date = new Date()): ForecastEvaluation {
  const actual = actualOutcome(finalScore)
  const pc = predictedClass(f.outcome)
  return {
    evaluatedAt: now.toISOString(),
    finalScore,
    actual,
    brier: brierScore(f.outcome, actual),
    logLoss: logLoss(f.outcome, actual),
    predictedClass: pc,
    correct: pc === actual,
    evaluationVersion: EVALUATION_VERSION,
  }
}

export interface PerformanceSummary {
  n: number
  accuracy: number | null
  accuracyCi: [number, number] | null
  meanBrier: number | null
  meanLogLoss: number | null
  /** Brier score of always predicting the base rates of the evaluated sample (reference). */
  baselineBrier: number | null
}

/** Wilson score interval for a binomial proportion (95%). */
export function wilsonInterval(successes: number, n: number, z = 1.96): [number, number] | null {
  if (n === 0) return null
  const p = successes / n
  const d = 1 + (z * z) / n
  const centre = (p + (z * z) / (2 * n)) / d
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d
  return [Math.max(0, centre - half), Math.min(1, centre + half)]
}

export function summarisePerformance(forecasts: SavedForecast[]): PerformanceSummary {
  const ev = forecasts.filter((f) => f.evaluation)
  const n = ev.length
  if (n === 0) return { n: 0, accuracy: null, accuracyCi: null, meanBrier: null, meanLogLoss: null, baselineBrier: null }
  const correct = ev.filter((f) => f.evaluation!.correct).length
  const counts = { home: 0, draw: 0, away: 0 }
  ev.forEach((f) => counts[f.evaluation!.actual]++)
  const rates: OutcomeProbs = { home: counts.home / n, draw: counts.draw / n, away: counts.away / n }
  const baseline = ev.reduce((s, f) => s + brierScore(rates, f.evaluation!.actual), 0) / n
  return {
    n,
    accuracy: correct / n,
    accuracyCi: wilsonInterval(correct, n),
    meanBrier: ev.reduce((s, f) => s + f.evaluation!.brier, 0) / n,
    meanLogLoss: ev.reduce((s, f) => s + f.evaluation!.logLoss, 0) / n,
    baselineBrier: baseline,
  }
}

export interface CalibrationBin {
  /** Bin centre, e.g. 0.05, 0.15, ... */
  predicted: number
  observed: number | null
  count: number
}

/** Calibration over every (forecast, outcome) pair: predicted probability vs observed frequency. */
export function calibrationBins(forecasts: SavedForecast[], bins = 10): CalibrationBin[] {
  const acc = Array.from({ length: bins }, () => ({ hits: 0, count: 0 }))
  for (const f of forecasts) {
    if (!f.evaluation) continue
    for (const k of ['home', 'draw', 'away'] as const) {
      const p = f.outcome[k]
      const idx = Math.min(bins - 1, Math.floor(p * bins))
      acc[idx].count++
      if (f.evaluation.actual === k) acc[idx].hits++
    }
  }
  return acc.map((b, i) => ({
    predicted: (i + 0.5) / bins,
    observed: b.count ? b.hits / b.count : null,
    count: b.count,
  }))
}

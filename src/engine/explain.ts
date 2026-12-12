import type { ForecastResult } from '@/domain/types'

export interface ExplanationPoint {
  kind: 'measured' | 'model'
  text: string
}

const f2 = (n: number) => n.toFixed(2)

/**
 * Deterministic explanation built only from numbers the engine computed. No generated claims
 * about injuries, line-ups or odds. 'measured' = counted from results; 'model' = derived estimate.
 */
export function explainForecast(f: ForecastResult, homeName: string, awayName: string): ExplanationPoint[] {
  const pts: ExplanationPoint[] = []
  const s = f.strengths
  const i = f.inputs

  pts.push({
    kind: 'measured',
    text: `The ${i.leagueMatches} completed matches used from this competition averaged ${f2(i.leagueAvgHomeGoals)} home goals and ${f2(i.leagueAvgAwayGoals)} away goals, so home teams scored about ${((s.homeAdvantage - 1) * 100).toFixed(0)}% more than visitors.`,
  })

  const att = (v: number, who: string) =>
    v > 1.1 ? `${who} score more than an average side (${f2(v)}× league rate)` : v < 0.9 ? `${who} score less than an average side (${f2(v)}× league rate)` : `${who} score at roughly the league rate (${f2(v)}×)`
  const def = (v: number, who: string) =>
    v < 0.9 ? `${who} concede less than an average side (${f2(v)}× league rate)` : v > 1.1 ? `${who} concede more than an average side (${f2(v)}× league rate)` : `${who} concede at roughly the league rate (${f2(v)}×)`

  pts.push({ kind: 'model', text: `${att(s.homeAttack, homeName)}; ${def(s.homeDefence, homeName)}.` })
  pts.push({ kind: 'model', text: `${att(s.awayAttack, awayName)}; ${def(s.awayDefence, awayName)}.` })
  pts.push({
    kind: 'model',
    text: `Combining these gives expected goals of ${f2(f.expectedGoals.home)} for ${homeName} and ${f2(f.expectedGoals.away)} for ${awayName}. The model turns these into a spread of possible scorelines and adds them up to get the chances of a home win, a draw and an away win.`,
  })

  const sorted = (['home', 'draw', 'away'] as const).slice().sort((a, b) => f.outcome[b] - f.outcome[a])
  const label = { home: `a win for ${homeName}`, draw: 'a draw', away: `a win for ${awayName}` }
  const gap = f.outcome[sorted[0]] - f.outcome[sorted[1]]
  pts.push({
    kind: 'model',
    text:
      gap < 0.08
        ? `The top two outcomes (${label[sorted[0]]} and ${label[sorted[1]]}) are within ${(gap * 100).toFixed(0)} percentage points, so there is no clear favourite.`
        : `${label[sorted[0]][0].toUpperCase()}${label[sorted[0]].slice(1)} is the most likely single outcome, but it is still estimated at ${(f.outcome[sorted[0]] * 100).toFixed(0)}%, so other outcomes remain very plausible.`,
  })
  return pts
}

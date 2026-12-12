import { describe, expect, it } from 'vitest'
import type { Dataset, Match, SavedForecast } from '@/domain/types'
import { buildDemoDataset } from '@/data/demo'
import { poissonPmf, scoreGrid, outcomeFromGrid } from './poisson'
import { forecastMatch, MODEL_VERSION } from './model'
import { actualOutcome, brierScore, calibrationBins, evaluateForecast, logLoss, predictedClass, summarisePerformance, wilsonInterval } from './evaluation'
import { backtest, evaluatePending, saveForecast, toSavedForecast } from './history'
import { analyseFixtures, largestGap, sortRows } from '@/lib/analysisRun'
import { datasetWithFixtures, withOdds } from '@/test/fixtures'

const sum = (p: { home: number; draw: number; away: number }) => p.home + p.draw + p.away

describe('Poisson maths', () => {
  it('the pmf matches known values and sums to ~1', () => {
    const p = poissonPmf(1.5, 30)
    expect(p[0]).toBeCloseTo(Math.exp(-1.5), 12)
    expect(p[2]).toBeCloseTo((Math.exp(-1.5) * 1.5 ** 2) / 2, 12)
    expect(p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10)
  })

  it('rejects a negative or non-finite rate', () => {
    expect(() => poissonPmf(-1, 5)).toThrow(RangeError)
    expect(() => poissonPmf(NaN, 5)).toThrow(RangeError)
  })

  it('equal rates give equal home and away win probability, and the three outcomes sum to 1', () => {
    const o = outcomeFromGrid(scoreGrid(1.3, 1.3, 10, -0.05))
    expect(o.home).toBeCloseTo(o.away, 10)
    expect(sum(o)).toBeCloseTo(1, 10)
    expect(o.draw).toBeGreaterThan(0.2)
  })

  it('a higher home rate raises the home win probability', () => {
    expect(outcomeFromGrid(scoreGrid(2.2, 0.8)).home).toBeGreaterThan(outcomeFromGrid(scoreGrid(1.2, 1.2)).home)
  })
})

describe('forecast model', () => {
  const ds = datasetWithFixtures(10)
  const target = ds.matches.find((m) => m.status === 'scheduled')!
  const f = forecastMatch(target, ds, { now: new Date() })

  it('produces a forecast with probabilities that sum to 100%, each between 0 and 1', () => {
    expect(f.available).toBe(true)
    if (!f.available) return
    expect(sum(f.outcome)).toBeCloseTo(1, 9)
    for (const k of ['home', 'draw', 'away'] as const) {
      expect(f.outcome[k]).toBeGreaterThan(0)
      expect(f.outcome[k]).toBeLessThan(1)
    }
    expect(f.expectedGoals.home).toBeGreaterThan(0)
    expect(f.expectedGoals.away).toBeGreaterThan(0)
  })

  it('records the model version and when the underlying data was retrieved', () => {
    if (!f.available) throw new Error('expected a forecast')
    expect(f.modelVersion).toBe(MODEL_VERSION)
    expect(f.inputs.dataFetchedAt).toBe(ds.fetchedAt)
    expect(f.inputs.asOf).toBe(target.kickoff)
  })

  it('declares what it cannot use (team news, xG) instead of pretending', () => {
    if (!f.available) throw new Error('expected a forecast')
    const codes = f.warnings.map((w) => w.code)
    expect(codes).toContain('NO_TEAM_NEWS')
    expect(codes).toContain('NO_XG')
    expect(codes).toContain('DEMO_DATA')
  })

  it('is deterministic for the same input', () => {
    const again = forecastMatch(target, ds, { now: new Date(f.available ? f.createdAt : 0) })
    expect(again).toEqual(f)
  })

  it('uses only results from strictly before kickoff: later results change nothing', () => {
    const later: Match = { ...target, id: 'future-result', status: 'finished', kickoff: new Date(Date.parse(target.kickoff) + 3_600_000).toISOString(), score: { home: 9, away: 0 } }
    const polluted: Dataset = { ...ds, matches: [...ds.matches, later] }
    const a = forecastMatch(target, ds, { now: new Date(f.available ? f.createdAt : 0) })
    const b = forecastMatch(target, polluted, { now: new Date(f.available ? f.createdAt : 0) })
    expect(b).toEqual(a)
  })

  it('refuses, with a reason, when the competition has too little history', () => {
    const thin: Dataset = { ...ds, matches: ds.matches.filter((m) => m.status !== 'finished').concat(ds.matches.filter((m) => m.status === 'finished').slice(0, 5)) }
    const r = forecastMatch(target, thin)
    expect(r.available).toBe(false)
    if (!r.available) expect(r.reason).toMatch(/Only \d+ completed matches/)
  })

  it('refuses when one of the teams has too few results', () => {
    const noHistory: Dataset = { ...ds, matches: ds.matches.filter((m) => !(m.status === 'finished' && (m.homeTeamId === target.homeTeamId || m.awayTeamId === target.homeTeamId))) }
    const r = forecastMatch(target, noHistory)
    expect(r.available).toBe(false)
    if (!r.available) expect(r.reason).toMatch(/home team has only 0 completed match/)
  })

  it('refuses a match with no valid kickoff', () => {
    const r = forecastMatch({ ...target, kickoff: 'not-a-date' }, ds)
    expect(r.available).toBe(false)
  })

  it('a team that scores more and concedes less is rated higher', () => {
    const base = buildDemoDataset(new Date())
    const t = base.matches.find((m) => m.status === 'scheduled')!
    const comp = base.matches.filter((m) => m.status === 'finished' && m.competitionId === t.competitionId)
    // Rewrite history so the home team always wins 4-0 and the away team always loses 0-4.
    const rewritten = base.matches.map((m) => {
      if (m.status !== 'finished' || !m.score) return m
      if (m.homeTeamId === t.homeTeamId) return { ...m, score: { home: 4, away: 0 } }
      if (m.awayTeamId === t.homeTeamId) return { ...m, score: { home: 0, away: 4 } }
      if (m.homeTeamId === t.awayTeamId) return { ...m, score: { home: 0, away: 4 } }
      if (m.awayTeamId === t.awayTeamId) return { ...m, score: { home: 4, away: 0 } }
      return m
    })
    expect(comp.length).toBeGreaterThan(20)
    const strong = forecastMatch(t, { ...base, matches: rewritten })
    const normal = forecastMatch(t, base)
    if (!strong.available || !normal.available) throw new Error('expected forecasts')
    expect(strong.outcome.home).toBeGreaterThan(normal.outcome.home)
  })
})

describe('forecast evaluation', () => {
  it('Brier score: a confident correct call is near 0, a confident wrong call near 2', () => {
    expect(brierScore({ home: 1, draw: 0, away: 0 }, 'home')).toBe(0)
    expect(brierScore({ home: 1, draw: 0, away: 0 }, 'away')).toBe(2)
    expect(brierScore({ home: 0.5, draw: 0.3, away: 0.2 }, 'home')).toBeCloseTo(0.25 + 0.09 + 0.04, 12)
    // a uniform guess scores 2/3 whatever happens
    expect(brierScore({ home: 1 / 3, draw: 1 / 3, away: 1 / 3 }, 'draw')).toBeCloseTo(2 / 3, 12)
  })

  it('log loss is finite even when the realised outcome was given probability 0', () => {
    expect(logLoss({ home: 0.5, draw: 0.3, away: 0.2 }, 'home')).toBeCloseTo(-Math.log(0.5), 12)
    expect(Number.isFinite(logLoss({ home: 1, draw: 0, away: 0 }, 'away'))).toBe(true)
  })

  it('derives the realised outcome from a score, and the predicted class from the highest probability', () => {
    expect(actualOutcome({ home: 2, away: 1 })).toBe('home')
    expect(actualOutcome({ home: 1, away: 1 })).toBe('draw')
    expect(actualOutcome({ home: 0, away: 3 })).toBe('away')
    expect(predictedClass({ home: 0.2, draw: 0.5, away: 0.3 })).toBe('draw')
  })

  it('Wilson interval brackets the observed rate and is null for n = 0', () => {
    expect(wilsonInterval(0, 0)).toBeNull()
    const [lo, hi] = wilsonInterval(50, 100)!
    expect(lo).toBeLessThan(0.5)
    expect(hi).toBeGreaterThan(0.5)
    expect(lo).toBeGreaterThan(0.39)
    expect(hi).toBeLessThan(0.61)
  })

  const forecast = (id: string, probs: SavedForecast['outcome'], score?: { home: number; away: number }): SavedForecast => {
    const f: SavedForecast = {
      id,
      matchId: id,
      competitionId: 'c',
      homeTeamName: 'H',
      awayTeamName: 'A',
      kickoff: '2026-10-16T12:00:00Z',
      createdAt: '2026-10-15T12:00:00Z',
      modelVersion: MODEL_VERSION,
      outcome: probs,
      expectedGoals: { home: 1, away: 1 },
      dataCompleteness: 0.8,
      quality: 'good',
      inputAsOf: '2026-10-16T12:00:00Z',
      inputFetchedAt: '2026-10-15T11:00:00Z',
      inputMatchCount: 100,
      mode: 'live',
      kind: 'saved',
    }
    return score ? { ...f, evaluation: evaluateForecast(f, score, new Date('2026-10-17T00:00:00Z')) } : f
  }

  it('summarises only evaluated forecasts, with n, and reports no accuracy when there are none', () => {
    expect(summarisePerformance([forecast('a', { home: 0.5, draw: 0.3, away: 0.2 })])).toMatchObject({ n: 0, accuracy: null, meanBrier: null })
    const s = summarisePerformance([
      forecast('a', { home: 0.6, draw: 0.25, away: 0.15 }, { home: 2, away: 0 }),
      forecast('b', { home: 0.6, draw: 0.25, away: 0.15 }, { home: 0, away: 1 }),
    ])
    expect(s.n).toBe(2)
    expect(s.accuracy).toBe(0.5)
    expect(s.meanBrier).toBeCloseTo((brierScore({ home: 0.6, draw: 0.25, away: 0.15 }, 'home') + brierScore({ home: 0.6, draw: 0.25, away: 0.15 }, 'away')) / 2, 12)
    expect(s.accuracyCi).not.toBeNull()
  })

  it('calibration bins count every (forecast, outcome) pair of evaluated forecasts and nothing else', () => {
    const bins = calibrationBins([forecast('a', { home: 0.55, draw: 0.25, away: 0.2 }, { home: 1, away: 0 }), forecast('pending', { home: 0.9, draw: 0.05, away: 0.05 })])
    expect(bins.reduce((n, b) => n + b.count, 0)).toBe(3)
    expect(bins[5]).toMatchObject({ count: 1, observed: 1 }) // 0.55 -> home happened
    expect(bins[9].count).toBe(0) // the un-evaluated 0.9 forecast is not counted
  })
})

describe('saving and evaluating forecasts without hindsight', () => {
  const ds = datasetWithFixtures(6, 3)
  const upcoming = ds.matches.filter((m) => m.status === 'scheduled' && Date.parse(m.kickoff) > Date.now())
  const names = { home: 'Home', away: 'Away' }
  const make = (m: Match, now = new Date()) => {
    const f = forecastMatch(m, ds, { now })
    if (!f.available) throw new Error('expected a forecast')
    return toSavedForecast(f, m, names, 'demo')
  }

  it('saves a pre-kickoff forecast, but never a second one for the same match and model version', () => {
    if (!upcoming.length) return
    const first = saveForecast([], make(upcoming[0]))
    expect(first.saved).toBe(true)
    const second = saveForecast(first.list, make(upcoming[0]))
    expect(second.saved).toBe(false)
    expect(second.list).toHaveLength(1)
  })

  it('refuses to save once the match has kicked off', () => {
    const m = ds.matches.find((x) => x.status === 'scheduled')!
    const saved = make(m, new Date(Date.parse(m.kickoff) - 3_600_000))
    const r = saveForecast([], saved, new Date(Date.parse(m.kickoff) + 1000))
    expect(r.saved).toBe(false)
    if (!r.saved) expect(r.reason).toMatch(/already kicked off/)
  })

  it('evaluates only against a verified final result, exactly once, and never touches the saved probabilities', () => {
    const m = ds.matches.find((x) => x.status === 'scheduled')!
    const saved = make(m, new Date(Date.parse(m.kickoff) - 3_600_000))
    const unfinished = evaluatePending([saved], ds)
    expect(unfinished[0].evaluation).toBeUndefined()

    const finishedDs: Dataset = { ...ds, matches: ds.matches.map((x) => (x.id === m.id ? { ...x, status: 'finished' as const, score: { home: 2, away: 2 } } : x)) }
    const once = evaluatePending([saved], finishedDs, new Date('2026-12-01T00:00:00Z'))
    expect(once[0].evaluation).toMatchObject({ actual: 'draw', finalScore: { home: 2, away: 2 } })
    expect(once[0].outcome).toEqual(saved.outcome)

    const laterDs: Dataset = { ...finishedDs, matches: finishedDs.matches.map((x) => (x.id === m.id ? { ...x, score: { home: 5, away: 0 } } : x)) }
    const twice = evaluatePending(once, laterDs, new Date('2027-01-01T00:00:00Z'))
    expect(twice).toBe(once) // untouched: an evaluation is never recomputed
  })

  it('ignores a "forecast" that was created after kickoff, because that is not a pre-match forecast', () => {
    const m = ds.matches.find((x) => x.status === 'scheduled')!
    const late = { ...make(m), createdAt: new Date(Date.parse(m.kickoff) + 3_600_000).toISOString() }
    const finishedDs: Dataset = { ...ds, matches: ds.matches.map((x) => (x.id === m.id ? { ...x, status: 'finished' as const, score: { home: 1, away: 0 } } : x)) }
    expect(evaluatePending([late], finishedDs)[0].evaluation).toBeUndefined()
  })

  it('backtests are labelled as backtests and use only information from before each match', () => {
    const rows = backtest(ds, { limit: 25 })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.kind === 'backtest' && r.evaluation)).toBe(true)
    expect(rows.every((r) => Date.parse(r.createdAt) === Date.parse(r.kickoff))).toBe(true)
    expect(rows.every((r) => Math.abs(sum(r.outcome) - 1) < 1e-9)).toBe(true)
  })
})

describe('analysing a selection of fixtures', () => {
  const ds = datasetWithFixtures(45, 25)
  const ids = ds.matches.filter((m) => m.status === 'scheduled').map((m) => m.id)

  it('analyses exactly the fixtures selected: 40 selected, 40 rows, none invented', () => {
    const run = analyseFixtures(ids.slice(0, 40), ds)
    expect(run.requested).toBe(40)
    expect(run.rows).toHaveLength(40)
    expect(run.skipped).toEqual([])
    expect(new Set(run.rows.map((r) => r.match.id)).size).toBe(40)
  })

  it('drops duplicates instead of analysing a fixture twice', () => {
    const run = analyseFixtures([ids[0], ids[0], ids[1]], ds)
    expect(run.requested).toBe(2)
    expect(run.rows.map((r) => r.match.id)).toEqual([ids[0], ids[1]])
  })

  it('computes each row from that fixture: estimates differ between different fixtures and are not copied', () => {
    const run = analyseFixtures(ids.slice(0, 20), ds)
    const homes = run.rows.filter((r) => r.forecast.available).map((r) => (r.forecast.available ? r.forecast.outcome.home : 0))
    expect(homes.length).toBeGreaterThan(5)
    expect(new Set(homes.map((h) => h.toFixed(6))).size).toBeGreaterThan(1)
    run.rows.forEach((r) => r.forecast.available && expect(sum(r.forecast.outcome)).toBeCloseTo(1, 9))
  })

  it('skips unknown, postponed and cancelled fixtures and says why; it does not guess', () => {
    const withBad: Dataset = {
      ...ds,
      matches: ds.matches.map((m) => (m.id === ids[0] ? { ...m, status: 'postponed' as const } : m.id === ids[1] ? { ...m, status: 'cancelled' as const } : m)),
    }
    const run = analyseFixtures([ids[0], ids[1], ids[2], 'ghost'], withBad)
    expect(run.rows.map((r) => r.match.id)).toEqual([ids[2]])
    expect(run.skipped.map((s) => s.matchId).sort()).toEqual([ids[0], ids[1], 'ghost'].sort())
    expect(run.skipped.find((s) => s.matchId === ids[0])!.reason).toMatch(/postponed/)
  })

  it('shows no market comparison when there are no odds, and explains why in the notes', () => {
    const run = analyseFixtures(ids.slice(0, 3), ds)
    run.rows.forEach((r) => {
      expect(r.market).toBeNull()
      expect(r.difference).toBeNull()
      expect(r.notes.join(' ')).toMatch(/no market odds, and none are invented/)
    })
  })

  it('when odds are supplied, includes the market-implied probabilities and the model-minus-market gap', () => {
    const odds = withOdds(ds, ids.slice(0, 2))
    const run = analyseFixtures(ids.slice(0, 3), odds)
    const [a, b, c] = run.rows
    expect(a.market?.margin).toBeGreaterThan(0)
    expect(b.market).not.toBeNull()
    expect(c.market).toBeNull() // no odds were supplied for this fixture, so none are shown
    expect(a.difference).not.toBeNull()
    expect(c.difference).toBeNull()
    expect(a.notes.join(' ')).toMatch(/only shows two estimates disagreeing/)
  })

  it('refuses to put a number on a fixture whose teams have no history, and says so', () => {
    const t = ds.matches.find((m) => m.id === ids[0])!
    const stripped: Dataset = { ...ds, matches: ds.matches.filter((m) => !(m.status === 'finished' && (m.homeTeamId === t.homeTeamId || m.awayTeamId === t.homeTeamId))) }
    const run = analyseFixtures([ids[0]], stripped)
    expect(run.rows[0].forecast.available).toBe(false)
    expect(run.rows[0].notes.join(' ')).toMatch(/only 0 completed match/)
  })

  it('sorts by chosen key in both directions, always putting rows without a value last', () => {
    const run = analyseFixtures(ids.slice(0, 6), withOdds(ds, ids.slice(0, 3)))
    const byGap = sortRows(run.rows, 'gap', 'desc')
    const gaps = byGap.map((r) => (largestGap(r.difference) ? Math.abs(largestGap(r.difference)!.points) : null))
    const present = gaps.filter((g): g is number => g !== null)
    expect(present).toEqual([...present].sort((x, y) => y - x))
    expect(gaps.slice(0, present.length).every((g) => g !== null)).toBe(true) // nulls trail
    expect(sortRows(run.rows, 'gap', 'asc').slice(-3).every((r) => r.difference === null)).toBe(true)
    const byKickoff = sortRows(run.rows, 'kickoff', 'desc').map((r) => Date.parse(r.match.kickoff))
    expect(byKickoff).toEqual([...byKickoff].sort((x, y) => y - x))
  })
})

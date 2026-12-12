import { describe, expect, it } from 'vitest'
import type { Dataset, OddsSnapshot } from '@/domain/types'
import { compareWithMarket, differenceFromMarket, impliedPercent, impliedProbability, isValidOdds, ODDS_STALE_MS, pickOdds } from './odds'

const NOW = new Date('2026-10-16T12:00:00Z')
const snap = (over: Partial<OddsSnapshot> = {}): OddsSnapshot => ({
  matchId: 'm1',
  market: 'Match result (1X2)',
  home: 2.0,
  draw: 3.5,
  away: 4.0,
  source: 'football-data.org',
  retrievedAt: '2026-10-16T11:00:00Z',
  ...over,
})
const ds = (odds: OddsSnapshot[]) => ({ odds }) as Pick<Dataset, 'odds'>

describe('implied probability: P = 1 / O', () => {
  it('converts decimal odds to a probability and a percentage', () => {
    expect(impliedProbability(2)).toBe(0.5)
    expect(impliedProbability(4)).toBe(0.25)
    expect(impliedPercent(4)).toBe(25)
    expect(impliedPercent(1.25)).toBeCloseTo(80, 10)
  })

  it.each([1, 0.5, 0, -2, NaN, Infinity])('rejects odds that cannot be decimal odds (%s)', (bad) => {
    expect(() => impliedProbability(bad)).toThrow(RangeError)
  })

  it('validates a whole 1X2 triple', () => {
    expect(isValidOdds({ home: 2, draw: 3, away: 4 })).toBe(true)
    expect(isValidOdds({ home: 2, draw: 1, away: 4 })).toBe(false)
    expect(isValidOdds({ home: 2, draw: NaN, away: 4 })).toBe(false)
  })
})

describe('bookmaker margin and margin-adjusted probabilities', () => {
  const c = compareWithMarket(snap(), { now: NOW, kickoff: '2026-10-17T12:00:00Z', status: 'scheduled' })!

  it('keeps the raw 1/O figures, which add up to MORE than 100%', () => {
    expect(c.rawImplied.home).toBeCloseTo(0.5, 10)
    expect(c.rawImplied.draw).toBeCloseTo(1 / 3.5, 10)
    expect(c.rawImplied.away).toBeCloseTo(0.25, 10)
    expect(c.aggregate).toBeCloseTo(0.5 + 1 / 3.5 + 0.25, 10)
    expect(c.aggregate).toBeGreaterThan(1)
  })

  it('reports the margin (overround) as the aggregate minus 1', () => {
    expect(c.margin).toBeCloseTo(c.aggregate - 1, 12)
    expect(c.margin).toBeCloseTo(0.0357, 3)
  })

  it('rescales proportionally so the three outcomes sum to exactly 100%', () => {
    const sum = c.marginAdjusted.home + c.marginAdjusted.draw + c.marginAdjusted.away
    expect(sum).toBeCloseTo(1, 12)
    expect(c.marginAdjusted.home).toBeCloseTo(0.5 / c.aggregate, 12)
  })

  it('returns the decimal odds exactly as supplied, with their source and retrieval time', () => {
    expect(c.decimal).toEqual({ home: 2, draw: 3.5, away: 4 })
    expect(c.source).toBe('football-data.org')
    expect(c.retrievedAt).toBe('2026-10-16T11:00:00Z')
    expect(c.market).toBe('Match result (1X2)')
  })

  it('a fair book (no margin) is left unchanged', () => {
    const fair = compareWithMarket(snap({ home: 2, draw: 4, away: 4 }), { now: NOW })!
    expect(fair.margin).toBeCloseTo(0, 12)
    expect(fair.marginAdjusted.home).toBeCloseTo(0.5, 12)
  })
})

describe('never fabricating odds', () => {
  it('returns nothing when there are no odds, or when they are invalid', () => {
    expect(compareWithMarket(undefined)).toBeNull()
    expect(compareWithMarket(snap({ draw: 0.9 }))).toBeNull()
  })

  it('picks the most recently retrieved valid snapshot for the right match only', () => {
    const list = ds([
      snap({ retrievedAt: '2026-10-16T08:00:00Z', home: 2 }),
      snap({ retrievedAt: '2026-10-16T10:00:00Z', home: 2.2 }),
      snap({ retrievedAt: '2026-10-16T11:30:00Z', home: 0.5 }), // newest, but invalid: ignored
      snap({ matchId: 'other', retrievedAt: '2026-10-16T11:45:00Z', home: 9 }),
    ])
    expect(pickOdds(list, 'm1')?.home).toBe(2.2)
    expect(pickOdds(list, 'missing')).toBeUndefined()
    expect(pickOdds(ds([]), 'm1')).toBeUndefined()
  })
})

describe('timestamp warnings', () => {
  it('says nothing about timing for fresh pre-match odds that carry a provider timestamp', () => {
    const c = compareWithMarket(snap({ providerUpdatedAt: '2026-10-16T10:59:00Z' }), { now: NOW, kickoff: '2026-10-17T12:00:00Z', status: 'scheduled' })!
    expect(c.warnings).toEqual([])
  })

  it('warns when the provider gives no timestamp of its own', () => {
    const c = compareWithMarket(snap(), { now: NOW, kickoff: '2026-10-17T12:00:00Z', status: 'scheduled' })!
    expect(c.warnings.join(' ')).toMatch(/does not say when these odds were last changed/)
  })

  it('warns when odds are older than the staleness limit', () => {
    const old = new Date(NOW.getTime() - ODDS_STALE_MS - 60_000).toISOString()
    const c = compareWithMarket(snap({ retrievedAt: old, providerUpdatedAt: old }), { now: NOW, kickoff: '2026-10-17T12:00:00Z', status: 'scheduled' })!
    expect(c.warnings.join(' ')).toMatch(/may have moved since/)
  })

  it.each([
    ['live', '2026-10-17T12:00:00Z'],
    ['finished', '2026-10-17T12:00:00Z'],
    ['scheduled', '2026-10-16T11:00:00Z'], // kickoff already passed
  ])('warns about comparing odds with a pre-match estimate once the match has started (%s)', (status, kickoff) => {
    const c = compareWithMarket(snap({ providerUpdatedAt: '2026-10-16T11:00:00Z' }), { now: NOW, kickoff, status })!
    expect(c.warnings.join(' ')).toMatch(/has started/)
  })
})

describe('difference from the market', () => {
  it('is model minus margin-adjusted market, in percentage points, and nets to zero', () => {
    const c = compareWithMarket(snap(), { now: NOW })!
    const model = { home: 0.55, draw: 0.25, away: 0.2 }
    const d = differenceFromMarket(model, c)
    expect(d.home).toBeCloseTo((0.55 - c.marginAdjusted.home) * 100, 10)
    expect(d.home + d.draw + d.away).toBeCloseTo(0, 10)
  })
})

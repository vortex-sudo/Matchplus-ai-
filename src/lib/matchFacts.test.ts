import { describe, expect, it } from 'vitest'
import { buildDemoDataset } from '@/data/demo'
import { recentForm, summarise } from '@/engine/form'
import { dataNotes, headToHeadFromDataset, recordSentence, reliableXg, summariseHeadToHead, type H2HState } from './matchFacts'
import type { Dataset, HeadToHeadMeeting, Match } from '@/domain/types'

const NOW = new Date('2026-10-13T12:00:00Z')
const ds = buildDemoDataset(NOW)
const upcoming = ds.matches.find((m) => m.status === 'scheduled')!

const meeting = (id: string, home: string, away: string, h: number, a: number): HeadToHeadMeeting => ({
  id, kickoff: '2026-01-01T15:00:00Z', competitionName: 'X', homeTeamId: home, awayTeamId: away, homeTeamName: home, awayTeamName: away, score: { home: h, away: a },
})

describe('form counting', () => {
  it('counts only matches played before kickoff, newest first, and the record adds up', () => {
    const entries = recentForm(upcoming.homeTeamId, ds, upcoming.kickoff, 5)
    expect(entries.length).toBeGreaterThan(0)
    for (let i = 1; i < entries.length; i++) expect(Date.parse(entries[i - 1].match.kickoff)).toBeGreaterThan(Date.parse(entries[i].match.kickoff))
    entries.forEach((e) => expect(Date.parse(e.match.kickoff)).toBeLessThan(Date.parse(upcoming.kickoff)))
    const s = summarise(entries)
    expect(s.wins + s.draws + s.losses).toBe(s.played)
    expect(s.goalsFor).toBe(entries.reduce((n, e) => n + e.scored, 0))
  })

  it('does not use the match itself or later results (no leakage)', () => {
    const finished = ds.matches.filter((m) => m.status === 'finished')
    const target = finished[Math.floor(finished.length / 2)]
    const honest = recentForm(target.homeTeamId, ds, target.kickoff, 40).map((e) => e.match.id)
    expect(honest).not.toContain(target.id)
    const tampered: Dataset = { ...ds, matches: ds.matches.map((m) => (Date.parse(m.kickoff) >= Date.parse(target.kickoff) && m.score ? { ...m, score: { home: 9, away: 0 } } : m)) }
    expect(recentForm(target.homeTeamId, tampered, target.kickoff, 40).map((e) => e.match.id)).toEqual(honest)
  })

  it('writes plain-English sentences from counted numbers, and handles no data', () => {
    const s = { played: 5, wins: 4, draws: 0, losses: 1, goalsFor: 10, goalsAgainst: 1, cleanSheets: 4, perMatchFor: 2, perMatchAgainst: 0.2 }
    expect(recordSentence('Alpha City', s)).toBe('Alpha City won 4, drew 0 and lost 1 of their last 5 matches, scoring 10 goals and conceding 1.')
    expect(recordSentence('Alpha City', { ...s, played: 1, wins: 1, draws: 0, losses: 0, goalsFor: 1 })).toContain('their last 1 match,')
    expect(recordSentence('Alpha City', { ...s, played: 4 }, 'home')).toContain('of their last 4 home matches,')
    expect(recordSentence('Levante', { ...s, played: 4 }, 'away')).toContain('of their last 4 away matches,')
    expect(recordSentence('Newcomers', { ...s, played: 0 }, 'home')).toBe('Newcomers has no completed home matches in the data we have.')
    expect(recordSentence('Newcomers', { ...s, played: 0 })).toBe('Newcomers has no completed matches in the data we have.')
  })
})

describe('head-to-head', () => {
  it('is counted from the meetings themselves, from the home team\'s point of view, whichever ground each was on', () => {
    const ms = [
      meeting('1', 'A', 'B', 3, 0), // A (our home team) wins at home
      meeting('2', 'B', 'A', 2, 0), // B wins at its own ground
      meeting('3', 'B', 'A', 1, 1), // draw
      meeting('4', 'B', 'A', 0, 2), // A wins away
    ]
    expect(summariseHeadToHead(ms, 'A', 'B')).toEqual({ meetings: 4, homeTeamWins: 2, awayTeamWins: 1, draws: 1, homeTeamGoals: 6, awayTeamGoals: 3 })
  })

  it('ignores meetings between other teams', () => {
    expect(summariseHeadToHead([meeting('1', 'A', 'C', 5, 0)], 'A', 'B').meetings).toBe(0)
  })

  it('finds earlier meetings in the loaded data, never the match itself or later ones', () => {
    const [a, b] = [upcoming.homeTeamId, upcoming.awayTeamId]
    const mk = (id: string, home: string, away: string, kickoff: string, h: number, a2: number): Match => ({
      ...upcoming, id, homeTeamId: home, awayTeamId: away, kickoff, status: 'finished', score: { home: h, away: a2 },
    })
    const withH2H: Dataset = {
      ...ds,
      matches: [...ds.matches, mk('old1', a, b, '2025-01-01T15:00:00Z', 1, 0), mk('old2', b, a, '2025-06-01T15:00:00Z', 2, 2), mk('later', a, b, '2099-01-01T15:00:00Z', 4, 4)],
    }
    const meetings = headToHeadFromDataset(upcoming, withH2H)
    const found = meetings.map((m) => m.id)
    expect(found).toContain('old1')
    expect(found).toContain('old2')
    expect(found).not.toContain('later') // after kickoff: excluded
    expect(found).not.toContain(upcoming.id) // the match itself: excluded
    expect(found.indexOf('old2')).toBeLessThan(found.indexOf('old1')) // newest first
    for (let i = 1; i < meetings.length; i++) expect(Date.parse(meetings[i - 1].kickoff)).toBeGreaterThanOrEqual(Date.parse(meetings[i].kickoff))
    // every meeting is between exactly these two teams
    for (const m of meetings) expect([m.homeTeamId, m.awayTeamId].sort()).toEqual([a, b].sort())
  })
})

describe('expected goals are shown only when reliable', () => {
  it('needs real values for several finished matches', () => {
    const fin = ds.matches.filter((m) => m.status === 'finished' && m.homeTeamId === upcoming.homeTeamId).slice(0, 4)
    const two: Dataset = { ...ds, stats: fin.slice(0, 2).map((m) => ({ matchId: m.id, teamId: upcoming.homeTeamId, xg: 1.5 })) }
    const four: Dataset = { ...ds, stats: fin.map((m) => ({ matchId: m.id, teamId: upcoming.homeTeamId, xg: 1.5 })) }
    expect(reliableXg(upcoming.homeTeamId, ds)).toBeNull() // demo has none
    expect(reliableXg(upcoming.homeTeamId, two)).toBeNull() // too few
    expect(reliableXg(upcoming.homeTeamId, four)).toBeCloseTo(1.5)
  })
})

describe('data notes (freshness and missing information)', () => {
  const args = (over: object = {}) => ({
    match: upcoming,
    dataset: ds,
    homeName: 'Home FC',
    awayName: 'Away FC',
    homeAll: recentForm(upcoming.homeTeamId, ds, upcoming.kickoff, 60),
    awayAll: recentForm(upcoming.awayTeamId, ds, upcoming.kickoff, 60),
    h2h: { status: 'ready', meetings: [] } as H2HState,
    now: NOW,
    ...over,
  })

  it('always reports the data source and when it was updated, and flags demo data', () => {
    const notes = dataNotes(args())
    expect(notes.some((n) => /last updated/.test(n.text))).toBe(true)
    expect(notes.some((n) => n.level === 'warning' && /simulated demo data/i.test(n.text))).toBe(true)
  })

  it('says plainly that shots, possession and xG are missing instead of estimating them', () => {
    expect(dataNotes(args()).some((n) => /not provided by this data source/.test(n.text) && /Nothing has been estimated/.test(n.text))).toBe(true)
  })

  it('says the provider is busy (not "unavailable") when head-to-head was rate limited', () => {
    const notes = dataNotes(args({ h2h: { status: 'unavailable', reason: 'rate_limited' } }))
    expect(notes.some((n) => /provider is busy/.test(n.text))).toBe(true)
    expect(notes.some((n) => /could not be loaded from the data source/.test(n.text))).toBe(false)
  })

  it('warns about thin samples and about unavailable head-to-head', () => {
    const notes = dataNotes(args({ homeAll: [], h2h: { status: 'unavailable' } }))
    expect(notes.some((n) => /Home FC has no completed matches/.test(n.text))).toBe(true)
    expect(notes.some((n) => /Head-to-head history could not be loaded/.test(n.text))).toBe(true)
    const small = dataNotes(args({ awayAll: recentForm(upcoming.awayTeamId, ds, upcoming.kickoff, 2) }))
    expect(small.some((n) => /only 2 completed matches/.test(n.text))).toBe(true)
  })

  it('warns when the page data is old', () => {
    const later = new Date(NOW.getTime() + 5 * 3_600_000)
    expect(dataNotes(args({ now: later })).some((n) => /was loaded/.test(n.text))).toBe(true)
  })
})


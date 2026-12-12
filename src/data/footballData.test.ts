import { describe, expect, it } from 'vitest'
import { loadFootballData, loadHeadToHead } from '../../supabase/functions/_shared/footballData'
import { datasetSchema, headToHeadSchema } from './schemas'

const team = (id: number, name: string) => ({ id, name, shortName: name, tla: name.slice(0, 3).toUpperCase(), crest: `https://crests.example/${id}.png` })
const payload = {
  competition: { id: 2021, name: 'Premier League', area: { name: 'England' } },
  filters: { season: '2026' },
  matches: [
    { id: 1, utcDate: '2026-10-03T14:00:00Z', status: 'FINISHED', homeTeam: team(1, 'Arsenal'), awayTeam: team(2, 'Chelsea'), score: { fullTime: { home: 2, away: 1 } }, lastUpdated: '2026-10-03T16:00:00Z' },
    { id: 2, utcDate: '2026-10-20T14:00:00Z', status: 'TIMED', homeTeam: team(2, 'Chelsea'), awayTeam: team(1, 'Arsenal'), score: { fullTime: { home: null, away: null } } },
    { id: 3, utcDate: '2026-10-13T19:00:00Z', status: 'IN_PLAY', homeTeam: team(3, 'Villa'), awayTeam: team(4, 'Spurs'), score: { fullTime: { home: 1, away: 0 } } },
    { id: 4, utcDate: '2026-10-25T14:00:00Z', status: 'SCHEDULED', homeTeam: { id: null, name: null }, awayTeam: team(1, 'Arsenal'), score: {} },
    { id: 5, utcDate: '2026-10-27T14:00:00Z', status: 'POSTPONED', homeTeam: team(3, 'Villa'), awayTeam: team(2, 'Chelsea'), score: { fullTime: { home: null, away: null } } },
  ],
}
const ok = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), { status: 200, ...init })

describe('football-data.org normaliser', () => {
  it('maps statuses, skips undecided ties, and only attaches scores to finished/live matches', async () => {
    const r = await loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: async () => ok(payload), now: new Date('2026-10-13T12:00:00Z') })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const matches = r.body.matches as { id: string; status: string; score?: unknown }[]
    expect(matches.map((m) => m.id).sort()).toEqual(['fd-1', 'fd-2', 'fd-3', 'fd-5'])
    expect(matches.find((m) => m.id === 'fd-1')).toMatchObject({ status: 'finished', score: { home: 2, away: 1 } })
    expect(matches.find((m) => m.id === 'fd-2')!.score).toBeUndefined()
    expect(matches.find((m) => m.id === 'fd-3')).toMatchObject({ status: 'live', score: { home: 1, away: 0 } })
    expect(matches.find((m) => m.id === 'fd-5')!.status).toBe('postponed')
  })

  it('produces a payload that passes the client-side schema', async () => {
    const r = await loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: async () => ok(payload) })
    if (!r.ok) throw new Error('expected ok')
    expect(datasetSchema.safeParse(r.body).success).toBe(true)
  })

  it('sends the key only as a header and never in the URL', async () => {
    let seenUrl = ''
    let seenHeaders: HeadersInit | undefined
    await loadFootballData({
      apiKey: 'SECRET',
      codes: ['PL'],
      fetchImpl: async (u, init) => {
        seenUrl = String(u)
        seenHeaders = init?.headers
        return ok(payload)
      },
    })
    expect(seenUrl).not.toContain('SECRET')
    expect(seenHeaders).toMatchObject({ 'X-Auth-Token': 'SECRET' })
  })

  it('skips competitions not on the plan but fails if none are available', async () => {
    const r = await loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: async () => new Response('', { status: 403 }) })
    expect(r).toMatchObject({ ok: false, status: 502 })
  })

  it('reports rate limiting with retry-after', async () => {
    const r = await loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: async () => new Response('', { status: 429, headers: { 'X-RequestCounter-Reset': '42' } }) })
    expect(r).toMatchObject({ ok: false, status: 429, retryAfter: '42' })
  })

  it('reports a rejected key and a timeout distinctly', async () => {
    const bad = await loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: async () => new Response('', { status: 400 }) })
    expect(bad).toMatchObject({ ok: false, error: expect.stringMatching(/rejected the API key/) })
    const hang: typeof fetch = (_u, init) =>
      new Promise((_r, rej) => init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('x'), { name: 'AbortError' }))))
    const slow = await loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: hang, timeoutMs: 30 })
    expect(slow).toMatchObject({ ok: false, status: 504 })
  })
})

describe('head-to-head loader', () => {
  const h2hPayload = {
    // The provider's own totals were seen disagreeing with its meetings; they must be ignored.
    aggregates: { numberOfMatches: 10, homeTeam: { id: 62, wins: 0, draws: 3, losses: 0 }, awayTeam: { id: 61, wins: 0, draws: 3, losses: 0 } },
    matches: [
      { id: 11, utcDate: '2025-04-26T15:00:00Z', status: 'FINISHED', competition: { name: 'Premier League' }, homeTeam: team(61, 'Chelsea'), awayTeam: team(62, 'Everton'), score: { fullTime: { home: 1, away: 0 } } },
      { id: 12, utcDate: '2026-03-21T15:00:00Z', status: 'FINISHED', competition: { name: 'Premier League' }, homeTeam: team(62, 'Everton'), awayTeam: team(61, 'Chelsea'), score: { fullTime: { home: 3, away: 0 } } },
      { id: 13, utcDate: '2026-12-01T15:00:00Z', status: 'SCHEDULED', competition: { name: 'Premier League' }, homeTeam: team(62, 'Everton'), awayTeam: team(61, 'Chelsea'), score: { fullTime: { home: null, away: null } } },
      { id: 14, utcDate: '2024-01-01T15:00:00Z', status: 'FINISHED', competition: { name: 'Cup' }, homeTeam: team(61, 'Chelsea'), awayTeam: team(62, 'Everton'), score: {} },
    ],
  }

  it('keeps only finished meetings with real scores, newest first, and ignores the provider totals', async () => {
    const r = await loadHeadToHead({ apiKey: 'k', matchId: '560603', fetchImpl: async () => ok(h2hPayload) })
    if (!r.ok) throw new Error('expected ok')
    expect(r.body.meetings.map((m: { id: string }) => m.id)).toEqual(['fd-12', 'fd-11'])
    expect(JSON.stringify(r.body)).not.toContain('aggregates')
    expect(headToHeadSchema.safeParse(r.body).success).toBe(true)
    expect(r.body.meetings[0]).toMatchObject({ homeTeamName: 'Everton', score: { home: 3, away: 0 } })
  })

  it('refuses anything but a plain numeric match id, without calling the network', async () => {
    let called = false
    for (const id of ['', 'abc', '12;rm', '../x', '1'.repeat(30)]) {
      const r = await loadHeadToHead({ apiKey: 'k', matchId: id, fetchImpl: async () => { called = true; return ok({}) } })
      expect(r).toMatchObject({ ok: false, status: 400 })
    }
    expect(called).toBe(false)
  })

  it('reports "not on this plan" and "no data" distinctly, and rate limiting with retry-after', async () => {
    expect(await loadHeadToHead({ apiKey: 'k', matchId: '1', fetchImpl: async () => new Response('', { status: 403 }) })).toMatchObject({ ok: false, status: 403 })
    expect(await loadHeadToHead({ apiKey: 'k', matchId: '1', fetchImpl: async () => new Response('', { status: 404 }) })).toMatchObject({ ok: false, status: 404 })
    expect(await loadHeadToHead({ apiKey: 'k', matchId: '1', fetchImpl: async () => new Response('', { status: 429, headers: { 'X-RequestCounter-Reset': '17' } }) })).toMatchObject({ ok: false, status: 429, retryAfter: '17' })
  })

  it('sends the key only as a header and clamps the limit', async () => {
    let url = ''
    let headers: HeadersInit | undefined
    await loadHeadToHead({ apiKey: 'SECRET', matchId: '5', limit: 9999, fetchImpl: async (u, init) => { url = String(u); headers = init?.headers; return ok({ matches: [] }) } })
    expect(url).not.toContain('SECRET')
    expect(url).toContain('limit=20')
    expect(headers).toMatchObject({ 'X-Auth-Token': 'SECRET' })
  })
})

describe('football-data.org odds mapping', () => {
  const withOdds = (odds: unknown) => ({ ...payload, matches: [{ ...payload.matches[1], odds }] })
  const load = (body: unknown) => loadFootballData({ apiKey: 'k', codes: ['PL'], fetchImpl: async () => ok(body), now: new Date('2026-10-13T12:00:00Z') })

  it('maps provider decimal odds to a 1X2 snapshot with source and retrieval time, and claims no provider timestamp', async () => {
    const r = await load(withOdds({ homeWin: 2.1, draw: 3.4, awayWin: 3.6 }))
    if (!r.ok) throw new Error('expected ok')
    expect(r.body.oddsStatus).toBe('available')
    expect(r.body.odds).toEqual([{ matchId: 'fd-2', market: 'Match result (1X2)', home: 2.1, draw: 3.4, away: 3.6, source: 'football-data.org', retrievedAt: '2026-10-13T12:00:00.000Z' }])
    expect(datasetSchema.safeParse(r.body).success).toBe(true)
  })

  it('reports "not in plan" when the provider says the Odds package is not active, and supplies no odds', async () => {
    const r = await load(withOdds({ msg: 'Please subscribe to the Odds-Package to get odds for this match.' }))
    if (!r.ok) throw new Error('expected ok')
    expect(r.body.oddsStatus).toBe('not_in_plan')
    expect(r.body.odds).toEqual([])
    expect(datasetSchema.safeParse(r.body).success).toBe(true)
  })

  it('reports "unavailable" when the provider sends no odds block at all', async () => {
    const r = await load(payload)
    if (!r.ok) throw new Error('expected ok')
    expect(r.body.oddsStatus).toBe('unavailable')
    expect(r.body.odds).toEqual([])
  })

  it.each([
    ['one price at or below 1', { homeWin: 1, draw: 3.4, awayWin: 3.6 }],
    ['a missing price', { homeWin: 2.1, draw: 3.4 }],
    ['non-numeric prices', { homeWin: 'evens', draw: 'x', awayWin: null }],
    ['a zero price', { homeWin: 0, draw: 3.4, awayWin: 3.6 }],
  ])('ignores %s instead of repairing or guessing it', async (_name, odds) => {
    const r = await load(withOdds(odds))
    if (!r.ok) throw new Error('expected ok')
    expect(r.body.odds).toEqual([])
    expect(r.body.oddsStatus).not.toBe('available')
  })
})

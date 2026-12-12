import { describe, expect, it } from 'vitest'
import { createLiveProvider, ProviderError } from './provider'
import { buildDemoDataset } from './demo'

const cfg = (fetchImpl: typeof fetch, timeoutMs = 200) => ({ baseUrl: 'https://x.supabase.co', anonKey: 'anon', fetchImpl, timeoutMs })
const json = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), { status: 200, ...init })

describe('live provider', () => {
  it('accepts a valid payload and marks mode live', async () => {
    const d = { ...buildDemoDataset(), mode: 'live', source: 'football-data.org', matches: [] }
    const ds = await createLiveProvider(cfg(async () => json(d))).load()
    expect(ds.mode).toBe('live')
  })

  it('rejects invalid payloads', async () => {
    const p = createLiveProvider(cfg(async () => json({ nonsense: true })))
    await expect(p.load()).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('rejects matches with identical home and away team', async () => {
    const d = buildDemoDataset()
    const bad = { ...d, matches: [{ ...d.matches[0], awayTeamId: d.matches[0].homeTeamId }] }
    await expect(createLiveProvider(cfg(async () => json(bad))).load()).rejects.toBeInstanceOf(ProviderError)
  })

  it('maps 429 to rate_limited with retry-after', async () => {
    const p = createLiveProvider(cfg(async () => new Response('', { status: 429, headers: { 'retry-after': '30' } })))
    await expect(p.load()).rejects.toMatchObject({ kind: 'rate_limited', retryAfterSeconds: 30 })
  })

  it('maps missing server key (503) to not_configured', async () => {
    const p = createLiveProvider(cfg(async () => json({ error: 'FOOTBALL_DATA_API_KEY is not set' }, { status: 503 })))
    await expect(p.load()).rejects.toMatchObject({ kind: 'not_configured' })
  })

  it('maps a hanging request to timeout', async () => {
    const hang: typeof fetch = (_u, init) =>
      new Promise((_r, rej) => {
        init?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))
      })
    await expect(createLiveProvider(cfg(hang, 50)).load()).rejects.toMatchObject({ kind: 'timeout' })
  })
})

describe('live refresh (loadLive)', () => {
  const m = {
    id: 'fd-1', competitionId: 'fd-2021', season: '2026', homeTeamId: 'fd-1', awayTeamId: 'fd-2',
    kickoff: '2026-10-13T15:00:00Z', status: 'live', score: { home: 1, away: 0 }, minute: 40, source: 'football-data.org', updatedAt: '2026-10-13T15:40:00Z',
  }

  it('requests the live overlay and validates it', async () => {
    let seen = ''
    const p = createLiveProvider(cfg(async (u) => { seen = String(u); return json({ fetchedAt: '2026-10-13T15:41:00Z', matches: [m] }) }))
    const o = await p.loadLive!()
    expect(seen).toContain('?live=1')
    expect(o.matches[0]).toMatchObject({ status: 'live', minute: 40 })
  })

  it('rejects malformed overlays (e.g. a negative score)', async () => {
    const p = createLiveProvider(cfg(async () => json({ fetchedAt: 'now', matches: [{ ...m, score: { home: -1, away: 0 } }] })))
    await expect(p.loadLive!()).rejects.toMatchObject({ kind: 'invalid_response' })
  })

  it('maps rate limiting on the live endpoint', async () => {
    const p = createLiveProvider(cfg(async () => new Response('', { status: 429, headers: { 'retry-after': '45' } })))
    await expect(p.loadLive!()).rejects.toMatchObject({ kind: 'rate_limited', retryAfterSeconds: 45 })
  })

  it('works with the same-origin dev proxy base URL "/"', async () => {
    let seen = ''
    const p = createLiveProvider({ baseUrl: '/', anonKey: 'x', fetchImpl: async (u) => { seen = String(u); return json({ fetchedAt: '2026-10-13T15:41:00Z', matches: [] }) } })
    await p.loadLive!()
    expect(seen).toBe('/functions/v1/football-data?live=1')
  })
})

describe('head-to-head (loadHeadToHead)', () => {
  const meeting = {
    id: 'fd-9', kickoff: '2026-03-21T15:00:00Z', competitionName: 'Premier League', homeTeamId: 'fd-62', awayTeamId: 'fd-61',
    homeTeamName: 'Everton FC', awayTeamName: 'Chelsea FC', score: { home: 3, away: 0 },
  }

  it('requests the numeric match id and returns validated meetings', async () => {
    let seen = ''
    const p = createLiveProvider(cfg(async (u) => { seen = String(u); return json({ fetchedAt: '2026-10-13T15:41:00Z', meetings: [meeting] }) }))
    const ms = await p.loadHeadToHead!('fd-560603')
    expect(seen).toContain('?h2h=560603')
    expect(ms[0]).toMatchObject({ homeTeamName: 'Everton FC', score: { home: 3, away: 0 } })
  })

  it('treats "not on this plan" (403/404) as not_available, not as a failure of the whole app', async () => {
    for (const status of [403, 404]) {
      const p = createLiveProvider(cfg(async () => new Response('', { status })))
      await expect(p.loadHeadToHead!('fd-1')).rejects.toMatchObject({ kind: 'not_available' })
    }
  })

  it('refuses ids that are not plain numbers and never calls the network for them', async () => {
    let called = false
    const p = createLiveProvider(cfg(async () => { called = true; return json({}) }))
    await expect(p.loadHeadToHead!('demo-w1-demo-prem-0')).rejects.toMatchObject({ kind: 'not_available' })
    await expect(p.loadHeadToHead!('fd-1;drop')).rejects.toMatchObject({ kind: 'not_available' })
    expect(called).toBe(false)
  })

  it('rejects malformed meetings', async () => {
    const p = createLiveProvider(cfg(async () => json({ fetchedAt: '2026-10-13T15:41:00Z', meetings: [{ ...meeting, score: { home: 'x', away: 0 } }] })))
    await expect(p.loadHeadToHead!('fd-1')).rejects.toMatchObject({ kind: 'invalid_response' })
  })
})

describe('demo dataset', () => {
  it('is deterministic for a given instant and invents no statistics', () => {
    const t = new Date('2026-10-13T12:00:00Z')
    expect(buildDemoDataset(t).matches).toEqual(buildDemoDataset(t).matches)
    expect(buildDemoDataset(t).stats).toHaveLength(0)
    expect(buildDemoDataset(t).matches.every((m) => m.source === 'demo')).toBe(true)
  })
})

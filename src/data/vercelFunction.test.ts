import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../../api/football-data'
import { datasetSchema, liveOverlaySchema } from './schemas'

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env

const team = (id: number, name: string) => ({ id, name, tla: name.slice(0, 3).toUpperCase() })
const match = (over: object) => ({
  id: 1,
  utcDate: '2026-10-13T15:00:00Z',
  status: 'FINISHED',
  competition: { id: 2021 },
  season: { startDate: '2026-08-15' },
  homeTeam: team(1, 'Alpha'),
  awayTeam: team(2, 'Bravo'),
  score: { fullTime: { home: 2, away: 1 } },
  ...over,
})

describe('Vercel function api/football-data', () => {
  const realFetch = globalThis.fetch
  beforeEach(() => {
    env.FOOTBALL_DATA_API_KEY = 'test-key'
    env.FOOTBALL_DATA_COMPETITIONS = 'PL'
  })
  afterEach(() => {
    globalThis.fetch = realFetch
    delete env.FOOTBALL_DATA_API_KEY
    delete env.FOOTBALL_DATA_COMPETITIONS
    vi.restoreAllMocks()
  })

  it('returns 503 with a clear message when the key is not configured', async () => {
    delete env.FOOTBALL_DATA_API_KEY
    const res = await GET(new Request('https://x.test/api/football-data'))
    expect(res.status).toBe(503)
    expect((await res.json()).error).toMatch(/FOOTBALL_DATA_API_KEY/)
  })

  it('serves the full dataset with long CDN caching and never leaks the key', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ competition: { id: 2021, name: 'Premier League', area: { name: 'England' } }, filters: { season: '2026' }, matches: [match({})] }), { status: 200 }),
    ) as unknown as typeof fetch
    const res = await GET(new Request('https://x.test/api/football-data'))
    const text = await res.text()
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=600')
    expect(datasetSchema.safeParse(JSON.parse(text)).success).toBe(true)
    expect(text).not.toContain('test-key')
  })

  it('serves the live overlay with short CDN caching', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ matches: [match({ status: 'IN_PLAY' })] }), { status: 200 })) as unknown as typeof fetch
    const res = await GET(new Request('https://x.test/api/football-data?live=1'))
    expect(res.status).toBe(200)
    expect(res.headers.get('Cache-Control')).toContain('s-maxage=30')
    const body = await res.json()
    expect(liveOverlaySchema.safeParse(body).success).toBe(true)
    expect(body.matches[0].status).toBe('live')
  })

  it('serves head-to-head for one match with long CDN caching, and rejects a bad id', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({ matches: [match({ id: 7, status: 'FINISHED', competition: { id: 2021, name: 'Premier League' } })] }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch
    const ok = await GET(new Request('https://x.test/api/football-data?h2h=560603'))
    expect(ok.status).toBe(200)
    expect(ok.headers.get('Cache-Control')).toContain('s-maxage=3600')
    const body = await ok.json()
    expect(body.meetings).toHaveLength(1)
    const bad = await GET(new Request('https://x.test/api/football-data?h2h=1;drop'))
    expect(bad.status).toBe(400)
  })

  it('does not cache errors and passes Retry-After through on rate limiting', async () => {
    globalThis.fetch = vi.fn(async () => new Response('', { status: 429, headers: { 'X-RequestCounter-Reset': '25' } })) as unknown as typeof fetch
    const res = await GET(new Request('https://x.test/api/football-data?live=1'))
    expect(res.status).toBe(429)
    expect(res.headers.get('Retry-After')).toBe('25')
    expect(res.headers.get('Cache-Control')).toBeNull()
  })
})

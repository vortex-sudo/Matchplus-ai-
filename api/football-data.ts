// Vercel Function: server-side proxy for football-data.org (production counterpart of the Vite dev proxy
// and the Supabase Edge Function; all three share supabase/functions/_shared/footballData.ts).
// The API key comes from the FOOTBALL_DATA_API_KEY environment variable and is never sent to the browser.
// ".js" is required: this is an ES-module project and Node's ESM loader needs explicit extensions at runtime.
import { DEFAULT_CODES, loadFootballData, loadHeadToHead, loadLiveOverlay } from '../supabase/functions/_shared/footballData.js'

declare const process: { env: Record<string, string | undefined> }

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

export async function GET(request: Request): Promise<Response> {
  const apiKey = process.env.FOOTBALL_DATA_API_KEY
  if (!apiKey) return json({ error: 'FOOTBALL_DATA_API_KEY is not set on the server.' }, 503)

  const params = new URL(request.url).searchParams
  const live = params.get('live') === '1'

  // Head-to-head for one match: one provider request, cached for an hour (past results don't change).
  const h2h = params.get('h2h')
  if (h2h !== null) {
    const r = await loadHeadToHead({ apiKey, matchId: h2h })
    if (!r.ok) return json({ error: r.error }, r.status, r.retryAfter ? { 'Retry-After': r.retryAfter } : {})
    return json(r.body, 200, { 'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=3600' })
  }

  // Shared CDN caching protects the provider's ~10 requests/minute limit no matter how many visitors there are.
  // Errors are never cached.
  if (live) {
    const r = await loadLiveOverlay({ apiKey })
    if (!r.ok) return json({ error: r.error }, r.status, r.retryAfter ? { 'Retry-After': r.retryAfter } : {})
    return json(r.body, 200, { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=30' })
  }

  const codes = (process.env.FOOTBALL_DATA_COMPETITIONS ?? DEFAULT_CODES.join(',')).split(',').map((s) => s.trim()).filter(Boolean)
  const r = await loadFootballData({ apiKey, codes })
  if (!r.ok) return json({ error: r.error }, r.status, r.retryAfter ? { 'Retry-After': r.retryAfter } : {})
  return json(r.body, 200, { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=300' })
}

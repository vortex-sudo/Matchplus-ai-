import type { Dataset, HeadToHeadMeeting, Match } from '@/domain/types'
import { buildDemoDataset } from './demo'
import { datasetSchema, headToHeadSchema, liveOverlaySchema } from './schemas'

export class ProviderError extends Error {
  constructor(
    message: string,
    public kind: 'timeout' | 'rate_limited' | 'invalid_response' | 'unavailable' | 'not_configured' | 'not_available',
    public retryAfterSeconds?: number,
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}

export interface LiveOverlay {
  fetchedAt: string
  matches: Match[]
}

export interface DataProvider {
  readonly mode: 'demo' | 'live'
  load(signal?: AbortSignal): Promise<Dataset>
  /** Cheap refresh of in-play status/scores (live providers only). */
  loadLive?(signal?: AbortSignal): Promise<LiveOverlay>
  /** Past meetings between the two teams of a match (live providers only). Rejects with kind "not_available" if the plan lacks it. */
  loadHeadToHead?(matchId: string, signal?: AbortSignal): Promise<HeadToHeadMeeting[]>
}

export const demoProvider: DataProvider = {
  mode: 'demo',
  async load() {
    return buildDemoDataset()
  },
}

export interface LiveProviderConfig {
  /** Supabase project URL (or "/" for the local dev proxy). */
  baseUrl: string
  anonKey: string
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

/**
 * Live provider: talks ONLY to our own Edge Function (`football-data`). The third-party API
 * key lives in the function's secrets and never reaches the browser.
 */
export function createLiveProvider(cfg: LiveProviderConfig): DataProvider {
  const doFetch = cfg.fetchImpl ?? fetch
  const endpoint = `${cfg.baseUrl.replace(/\/$/, '')}/functions/v1/football-data`

  async function get(url: string, signal?: AbortSignal): Promise<unknown> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), cfg.timeoutMs ?? 15_000)
    signal?.addEventListener('abort', () => ctrl.abort())
    let res: Response
    try {
      res = await doFetch(url, { headers: { Authorization: `Bearer ${cfg.anonKey}`, apikey: cfg.anonKey }, signal: ctrl.signal })
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw new ProviderError('The football data service timed out.', 'timeout')
      throw new ProviderError('Could not reach the football data service.', 'unavailable')
    } finally {
      clearTimeout(timer)
    }

    if (res.status === 429) {
      const ra = Number(res.headers.get('retry-after'))
      throw new ProviderError('The data provider rate limit was reached. Try again shortly.', 'rate_limited', Number.isFinite(ra) ? ra : undefined)
    }
    if (res.status === 403 || res.status === 404) {
      throw new ProviderError('This information is not available from the data provider.', 'not_available')
    }
    if (res.status === 503) {
      let msg = 'The football data provider is not configured on the server.'
      try {
        const body = await res.json()
        if (body?.error) msg = String(body.error)
      } catch {
        /* keep default */
      }
      throw new ProviderError(msg, 'not_configured')
    }
    if (!res.ok) throw new ProviderError(`The football data service returned an error (${res.status}).`, 'unavailable')

    try {
      return await res.json()
    } catch {
      throw new ProviderError('The football data service returned unreadable data.', 'invalid_response')
    }
  }

  return {
    mode: 'live',
    async load(signal) {
      const parsed = datasetSchema.safeParse(await get(endpoint, signal))
      if (!parsed.success) throw new ProviderError('The football data response failed validation and was rejected.', 'invalid_response')
      return parsed.data as Dataset
    },
    async loadLive(signal) {
      const parsed = liveOverlaySchema.safeParse(await get(`${endpoint}?live=1`, signal))
      if (!parsed.success) throw new ProviderError('The live update failed validation and was rejected.', 'invalid_response')
      return parsed.data as LiveOverlay
    },
    async loadHeadToHead(matchId, signal) {
      const numeric = matchId.replace(/^fd-/, '')
      if (!/^\d{1,12}$/.test(numeric)) throw new ProviderError('Head-to-head history is not available for this match.', 'not_available')
      const parsed = headToHeadSchema.safeParse(await get(`${endpoint}?h2h=${numeric}`, signal))
      if (!parsed.success) throw new ProviderError('The head-to-head response failed validation and was rejected.', 'invalid_response')
      return parsed.data.meetings as HeadToHeadMeeting[]
    },
  }
}

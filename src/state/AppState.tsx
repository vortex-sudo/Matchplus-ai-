import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import type { Competition, Dataset, HeadToHeadMeeting, Match, SavedForecast, Team } from '@/domain/types'
import { createLiveProvider, demoProvider, ProviderError, type DataProvider } from '@/data/provider'
import { usePersistentState } from '@/lib/usePersistentState'
import { localTimeZone } from '@/lib/util'
import { clearAllLocalData } from '@/lib/localData'
import { applyLiveOverlay, needsLiveRefresh } from '@/engine/live'
import { evaluatePending, saveForecast } from '@/engine/history'

export const LIVE_POLL_MS = 60_000

type Status = 'loading' | 'ready' | 'error'

interface AppState {
  dataset: Dataset | null
  status: Status
  error: { message: string; kind: ProviderError['kind'] | 'unknown' } | null
  /** Reload everything from the provider. */
  refresh: () => void
  /** Cheap refresh of in-play scores (one provider request). */
  refreshLive: () => Promise<void>
  /** Message from the most recent live refresh, if it failed (last good data is kept). */
  liveError: string | null
  liveConfigured: boolean
  forcedDemo: boolean
  setForcedDemo: (v: boolean) => void
  getTeam: (id: string) => Team | undefined
  teamName: (id: string) => string
  getCompetition: (id: string) => Competition | undefined
  getMatch: (id: string) => Match | undefined
  /** Forecasts saved in this browser for the CURRENT data mode only: demo and live records are never mixed. */
  forecasts: SavedForecast[]
  /** Save forecasts made BEFORE kickoff. Existing ones are never replaced. Returns how many were stored. */
  saveForecasts: (list: SavedForecast[]) => { saved: number; duplicates: number; rejected: number }
  /** The visitor's own time zone; every time shown is in it. */
  tz: string
  /** null when the data source cannot provide head-to-head history (e.g. demo data). */
  loadHeadToHead: ((matchId: string) => Promise<HeadToHeadMeeting[]>) | null
  /** Deletes everything stored in this browser (incl. privacy choice) and remounts the app. Returns items removed. */
  resetAllLocalData: () => number
}

const Ctx = createContext<AppState | null>(null)

export function useApp(): AppState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useApp must be used inside <AppProvider>')
  return v
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export function AppProvider({ children, provider }: { children: ReactNode; provider?: DataProvider }) {
  const liveConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY)
  const [forcedDemo, setForcedDemo] = usePersistentState<boolean>('mp.forcedDemo', false)
  const tz = useMemo(() => localTimeZone(), [])
  const [allForecasts, setAllForecasts] = usePersistentState<SavedForecast[]>('mp.forecasts', [])

  const [dataset, setDataset] = useState<Dataset | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState<AppState['error']>(null)
  const [tick, setTick] = useState(0)
  const reqId = useRef(0)

  const activeProvider = useMemo<DataProvider>(() => {
    if (provider) return provider
    if (liveConfigured && !forcedDemo) return createLiveProvider({ baseUrl: SUPABASE_URL!, anonKey: SUPABASE_KEY! })
    return demoProvider
  }, [provider, liveConfigured, forcedDemo])

  // The public landing page and the legal pages don't need football data, so visiting them costs the provider
  // nothing. Loading starts when someone enters the app, and is not repeated for the same provider/refresh.
  const { pathname } = useLocation()
  const needsData = !(pathname === '/' || pathname.startsWith('/legal'))
  const loadedFor = useRef<{ p: DataProvider; t: number } | null>(null)

  useEffect(() => {
    if (!needsData) return
    if (loadedFor.current && loadedFor.current.p === activeProvider && loadedFor.current.t === tick) return
    const id = ++reqId.current
    const ctrl = new AbortController()
    setStatus('loading')
    setError(null)
    activeProvider
      .load(ctrl.signal)
      .then((d) => {
        if (id !== reqId.current) return
        loadedFor.current = { p: activeProvider, t: tick }
        setDataset(d)
        setStatus('ready')
      })
      .catch((e: unknown) => {
        if (id !== reqId.current) return
        // Never fall back to fake data silently: surface the failure and let the user choose.
        setDataset(null)
        setError({ message: e instanceof Error ? e.message : 'Unknown error', kind: e instanceof ProviderError ? e.kind : 'unknown' })
        setStatus('error')
      })
    return () => ctrl.abort()
  }, [activeProvider, tick, needsData])

  // When verified results arrive, evaluate saved forecasts exactly once.
  useEffect(() => {
    if (!dataset) return
    setAllForecasts((prev) => evaluatePending(prev, dataset))
  }, [dataset, setAllForecasts])

  // Counts are computed from the current list synchronously (not inside a state updater, which React may run later or twice).
  const forecastsRef = useRef<SavedForecast[]>(allForecasts)
  forecastsRef.current = allForecasts
  const saveForecasts = useCallback(
    (list: SavedForecast[]) => {
      let cur = forecastsRef.current
      let saved = 0
      let duplicates = 0
      let rejected = 0
      for (const f of list) {
        const r = saveForecast(cur, f)
        if (r.saved) saved++
        else if (/already saved/.test(r.reason)) duplicates++
        else rejected++
        cur = r.list
      }
      if (saved > 0) {
        forecastsRef.current = cur
        setAllForecasts(cur)
      }
      return { saved, duplicates, rejected }
    },
    [setAllForecasts],
  )

  // Live refresh: one provider request, merged into the data already loaded.
  const [liveError, setLiveError] = useState<string | null>(null)
  const datasetRef = useRef<Dataset | null>(null)
  datasetRef.current = dataset
  const pausedUntil = useRef(0)
  const inFlight = useRef(false)

  const runLive = useCallback(
    async (force: boolean) => {
      const d = datasetRef.current
      if (!activeProvider.loadLive || activeProvider.mode !== 'live' || !d || inFlight.current) return
      if (!force && (document.hidden || !needsLiveRefresh(d))) return
      if (Date.now() < pausedUntil.current) {
        if (force) setLiveError('The data provider asked us to slow down. Try again in a minute.')
        return
      }
      inFlight.current = true
      try {
        const overlay = await activeProvider.loadLive()
        setDataset((cur) => (cur ? applyLiveOverlay(cur, overlay) : cur))
        setLiveError(null)
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
        if (e instanceof ProviderError && e.kind === 'rate_limited') pausedUntil.current = Date.now() + (e.retryAfterSeconds ?? 60) * 1000
        setLiveError(e instanceof Error ? e.message : 'Live update failed')
      } finally {
        inFlight.current = false
      }
    },
    [activeProvider],
  )

  useEffect(() => {
    if (!activeProvider.loadLive || activeProvider.mode !== 'live') return
    const id = window.setInterval(() => void runLive(false), LIVE_POLL_MS)
    const onVisible = () => {
      if (!document.hidden) void runLive(false)
    }
    document.addEventListener('visibilitychange', onVisible)
    void runLive(false)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [activeProvider, status, runLive])

  const maps = useMemo(
    () => ({
      teams: new Map((dataset?.teams ?? []).map((t) => [t.id, t])),
      comps: new Map((dataset?.competitions ?? []).map((c) => [c.id, c])),
      matches: new Map((dataset?.matches ?? []).map((m) => [m.id, m])),
    }),
    [dataset],
  )

  // Head-to-head: a stable function (so effects that use it don't re-run on every render), with one shared request
  // per match. Failed requests are forgotten so the visitor can retry; successes are reused for the session.
  const loadHeadToHead = useMemo(() => {
    if (!activeProvider.loadHeadToHead) return null
    const cache = new Map<string, Promise<HeadToHeadMeeting[]>>()
    return (id: string) => {
      const hit = cache.get(id)
      if (hit) return hit
      const p = activeProvider.loadHeadToHead!(id).catch((e: unknown) => {
        cache.delete(id)
        throw e
      })
      cache.set(id, p)
      return p
    }
  }, [activeProvider])

  const value: AppState = {
    dataset,
    status,
    error,
    refresh: () => setTick((t) => t + 1),
    refreshLive: () => runLive(true),
    liveError,
    liveConfigured,
    forcedDemo,
    setForcedDemo,
    getTeam: (id) => maps.teams.get(id),
    teamName: (id) => maps.teams.get(id)?.name ?? 'Unknown team',
    getCompetition: (id) => maps.comps.get(id),
    getMatch: (id) => maps.matches.get(id),
    forecasts: dataset ? allForecasts.filter((f) => f.mode === dataset.mode) : [],
    saveForecasts,
    tz,
    loadHeadToHead,
    resetAllLocalData: () => {
      // Clear storage first; the app root listens for this event and remounts, so nothing deleted survives in memory.
      const removed = clearAllLocalData()
      window.dispatchEvent(new Event('mp:data-deleted'))
      return removed
    },
  }

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

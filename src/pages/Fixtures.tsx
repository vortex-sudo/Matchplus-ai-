import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Info, Search } from 'lucide-react'
import type { Dataset, Match } from '@/domain/types'
import { useApp } from '@/state/AppState'
import { WithData } from '@/components/WithData'
import { FixtureRow } from '@/components/FixtureRow'
import { AnalysisWorkspace } from '@/components/AnalysisWorkspace'
import { AnalysisResults } from '@/components/AnalysisResults'
import { TrackRecord } from '@/components/TrackRecord'
import { Button, EmptyState, inputCls, PageHeader } from '@/components/ui'
import { analyseFixtures, type AnalysisRun } from '@/lib/analysisRun'
import { toSavedForecast } from '@/engine/history'
import { usePersistentState } from '@/lib/usePersistentState'
import { useSelection } from '@/lib/useSelection'
import { addDays, dayKey, friendlyDayLabel } from '@/lib/util'

type Span = 'day' | 'week' | 'month'
const SPAN_DAYS: Record<Span, number> = { day: 1, week: 7, month: 30 }
const SPAN_LABEL: Record<Span, string> = { day: 'on', week: 'in the next 7 days', month: 'in the next 30 days' }

export function Fixtures() {
  return <WithData>{(d) => <FixturesInner dataset={d} />}</WithData>
}

function FixturesInner({ dataset }: { dataset: Dataset }) {
  const { teamName, getCompetition, tz, forecasts, saveForecasts } = useApp()
  const selection = useSelection()
  const today = dayKey(new Date(), tz)
  const [date, setDate] = useState(today)
  const [span, setSpan] = usePersistentState<Span>('mp.fixSpan', 'day')
  const [comp, setComp] = usePersistentState<string>('mp.fixComp', 'all')
  const [query, setQuery] = usePersistentState<string>('mp.fixQuery', '')
  const [run, setRun] = useState<AnalysisRun | null>(null)
  const [saveSummary, setSaveSummary] = useState<string | null>(null)
  const [analysing, setAnalysing] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  const days = SPAN_DAYS[span] ?? 1
  const compId = dataset.competitions.some((c) => c.id === comp) ? comp : 'all'

  // Fixtures in the chosen day range that match the competition and search.
  const matchesFilters = useMemo(() => {
    const q = query.trim().toLowerCase()
    return dataset.matches.filter((m) => {
      if (compId !== 'all' && m.competitionId !== compId) return false
      if (q && !`${teamName(m.homeTeamId)} ${teamName(m.awayTeamId)}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [dataset, compId, query, teamName])

  const inRange = useMemo(() => {
    const keys = new Set(Array.from({ length: days }, (_, i) => addDays(date, i)))
    return matchesFilters.filter((m) => keys.has(dayKey(m.kickoff, tz))).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff))
  }, [matchesFilters, date, days, tz])

  // Eligible = real fixtures that can be analysed: not postponed or cancelled. Only these ever count toward a target.
  const eligible = useMemo(() => inRange.filter((m) => m.status !== 'postponed' && m.status !== 'cancelled'), [inRange])

  const groups = useMemo(() => {
    const map = new Map<string, Match[]>()
    for (const m of inRange) map.set(m.competitionId, [...(map.get(m.competitionId) ?? []), m])
    return [...map.entries()]
  }, [inRange])

  const nearest = useMemo(() => {
    if (inRange.length) return null
    const keys = [...new Set(matchesFilters.map((m) => dayKey(m.kickoff, tz)))].sort()
    return { after: keys.find((k) => k >= addDays(date, days)), before: [...keys].reverse().find((k) => k < date) }
  }, [inRange.length, matchesFilters, date, days, tz])

  const withOdds = inRange.filter((m) => dataset.odds.some((o) => o.matchId === m.id)).length

  const analyse = () => {
    setAnalysing(true)
    setRunError(null)
    try {
      const result = analyseFixtures(selection.ids, dataset, new Date())
      // Forecasts for matches that have not started are saved BEFORE kickoff so they can be checked against the result.
      const now = Date.now()
      const toSave = result.rows
        .filter((r) => r.forecast.available && r.match.status === 'scheduled' && Date.parse(r.match.kickoff) > now)
        .map((r) => toSavedForecast(r.forecast as Extract<typeof r.forecast, { available: true }>, r.match, { home: r.homeName, away: r.awayName }, dataset.mode))
      const s = saveForecasts(toSave)
      setSaveSummary(
        toSave.length === 0
          ? 'No forecasts were saved: none of these matches is upcoming with enough data.'
          : `${s.saved} forecast${s.saved === 1 ? '' : 's'} saved in this browser before kickoff${s.duplicates ? `, ${s.duplicates} already saved earlier (kept unchanged)` : ''}.`,
      )
      setRun(result)
    } catch (e) {
      // Never claim an analysis completed when it did not.
      setRun(null)
      setSaveSummary(null)
      setRunError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setAnalysing(false)
    }
  }

  useEffect(() => {
    if (!run) return
    // Bring the results into view. Guarded: not every environment implements it, and reduced-motion users get no animation.
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    resultsRef.current?.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [run])

  const filtersActive = Boolean(query || compId !== 'all' || span !== 'day' || date !== today)

  return (
    <>
      <PageHeader title="Fixtures" subtitle="Browse matches by day, select the ones you want to review, and analyse them together." />

      <section aria-label="Filters" className="mb-4 rounded-2xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-control bg-surface-2">
            <button className="rounded-l-xl p-2.5 text-muted hover:text-ink" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <label className="relative min-w-[120px] cursor-pointer px-3 py-2 text-center text-sm font-semibold">
              {friendlyDayLabel(date, today)}
              <input
                type="date"
                aria-label="Choose date"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={date}
                onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
                onChange={(e) => e.target.value && setDate(e.target.value)}
              />
            </label>
            <button className="rounded-r-xl p-2.5 text-muted hover:text-ink" aria-label="Next day" onClick={() => setDate(addDays(date, 1))}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>
          {date !== today && (
            <Button variant="ghost" onClick={() => setDate(today)}>
              Today
            </Button>
          )}
          <select aria-label="Show" className={`${inputCls} py-2.5`} value={span} onChange={(e) => setSpan(e.target.value as Span)}>
            <option value="day">This day only</option>
            <option value="week">Next 7 Days</option>
            <option value="month">Next 30 days</option>
          </select>
          <select aria-label="Competition" className={`${inputCls} py-2.5`} value={compId} onChange={(e) => setComp(e.target.value)}>
            <option value="all">All competitions</option>
            {dataset.competitions.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
            <input className={`${inputCls} w-full py-2.5 pl-9`} type="search" aria-label="Search teams" placeholder="Search teams, e.g. Alpha" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {filtersActive && (
            <Button
              variant="ghost"
              onClick={() => {
                setDate(today)
                setSpan('day')
                setComp('all')
                setQuery('')
              }}
            >
              Reset
            </Button>
          )}
        </div>
      </section>

      <AnalysisWorkspace dataset={dataset} eligible={eligible} selection={selection} onAnalyse={analyse} analysing={analysing} />

      {runError && (
        <p role="alert" className="mb-4 rounded-xl border border-bad/40 bg-bad/5 p-3 text-sm text-bad">
          The analysis could not be completed ({runError}). No results are shown. Please try again.
        </p>
      )}
      <div ref={resultsRef} className="scroll-mt-4">
        {run && <AnalysisResults run={run} saveSummary={saveSummary} />}
      </div>

      <p className="mb-3 text-sm text-muted" aria-live="polite">
        {inRange.length} fixture{inRange.length === 1 ? '' : 's'} {span === 'day' ? `on ${friendlyDayLabel(date, today).toLowerCase()}` : SPAN_LABEL[span]}
        {compId !== 'all' ? ` in ${getCompetition(compId)?.name ?? 'this competition'}` : ''}
        {query.trim() ? ` matching "${query.trim()}"` : ''}
        {inRange.length > 0 && inRange.length !== eligible.length ? ` (${inRange.length - eligible.length} postponed or cancelled, not eligible)` : ''}
      </p>
      <p className="mb-3 flex gap-2 text-sm text-muted">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Market odds:{' '}
          {dataset.oddsStatus === 'available'
            ? `supplied for ${withOdds} of the ${inRange.length} fixtures shown (source: ${dataset.odds[0]?.source ?? 'provider'}).`
            : dataset.oddsStatus === 'not_in_plan'
              ? "not included in the current data plan (the provider sells odds as a separate add-on), so none are shown."
              : dataset.mode === 'demo'
                ? 'demo data has no odds, and none are invented.'
                : 'the provider supplied none, so none are shown.'}
        </span>
      </p>

      {inRange.length === 0 ? (
        <EmptyState
          title="No fixtures found"
          body="There are no matches for this date range and these filters in the data source."
          action={
            <span className="flex flex-wrap justify-center gap-2">
              {nearest?.before && <Button onClick={() => setDate(nearest.before!)}>Previous matches: {friendlyDayLabel(nearest.before, today)}</Button>}
              {nearest?.after && (
                <Button variant="primary" onClick={() => setDate(nearest.after!)}>
                  Next matches: {friendlyDayLabel(nearest.after, today)}
                </Button>
              )}
            </span>
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map(([cid, ms]) => (
            <section key={cid} aria-label={getCompetition(cid)?.name ?? 'Competition'} className="overflow-hidden rounded-2xl border border-line bg-surface">
              <h2 className="flex items-center justify-between border-b border-line bg-surface-2/40 px-4 py-2.5 text-sm font-semibold">
                <span>{getCompetition(cid)?.name ?? 'Unknown competition'}</span>
                <span className="font-normal text-muted">{ms.length}</span>
              </h2>
              <div className="mp-stagger divide-y divide-line">
                {ms.map((m) => {
                  const ok = m.status !== 'postponed' && m.status !== 'cancelled'
                  return (
                    <FixtureRow
                      key={m.id}
                      match={m}
                      dataset={dataset}
                      showDate={span !== 'day'}
                      selected={selection.ids.includes(m.id)}
                      onToggle={ok ? () => selection.toggle(m.id) : undefined}
                      selectDisabled={selection.full}
                    />
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      <div className="mt-6">
        <TrackRecord dataset={dataset} forecasts={forecasts} tz={tz} />
      </div>
    </>
  )
}

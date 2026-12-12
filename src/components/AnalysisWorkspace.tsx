import { useId, useState } from 'react'
import { ArrowDownUp, BarChart3, X } from 'lucide-react'
import type { Dataset, Match } from '@/domain/types'
import { useApp } from '@/state/AppState'
import { counters, fillMessage, fillToTarget, MAX_TARGET, MIN_TARGET, TARGET_PRESETS, validateTarget, type useSelection } from '@/lib/useSelection'
import { fmtFriendly } from '@/lib/util'
import { Button, inputCls, SectionTitle } from './ui'

type Selection = ReturnType<typeof useSelection>

/**
 * The analysis workspace: choose how many fixtures to review (5, 10, 20, 40 or a custom number), see live counters,
 * review and edit the selection, then run the analysis. Counters are derived from real data on every render.
 */
export function AnalysisWorkspace({
  dataset,
  eligible,
  selection,
  onAnalyse,
  analysing,
}: {
  dataset: Dataset
  /** Fixtures in the current date range / filters that can be analysed (not postponed or cancelled). */
  eligible: Match[]
  selection: Selection
  onAnalyse: () => void
  analysing: boolean
}) {
  const { teamName, getCompetition, tz } = useApp()
  const [custom, setCustom] = useState('')
  const [customError, setCustomError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dir, setDir] = useState<'asc' | 'desc'>('asc')
  const customId = useId()

  const byId = new Map(dataset.matches.map((m) => [m.id, m]))
  const selectedMatches = selection.ids
    .map((id) => byId.get(id))
    .filter((m): m is Match => Boolean(m))
    .sort((a, b) => (dir === 'asc' ? 1 : -1) * (Date.parse(a.kickoff) - Date.parse(b.kickoff)))
  const c = counters(selection.target, selectedMatches.length, eligible.length)

  /** Set the target and fill the selection from the fixtures that actually exist in the current view. */
  const applyTarget = (n: number) => {
    // Upcoming fixtures first (an estimate is most useful before kickoff), then anything already under way or finished.
    const now = Date.now()
    const started = (m: Match) => m.status !== 'scheduled' || Date.parse(m.kickoff) <= now
    const ordered = [...eligible].sort((a, b) => Number(started(a)) - Number(started(b)) || Date.parse(a.kickoff) - Date.parse(b.kickoff))
    const fill = fillToTarget(
      ordered.map((m) => m.id),
      n,
    )
    selection.setTarget(n)
    selection.replace(fill.selected, n)
    setNotice(fillMessage(n, eligible.length, fill.selected.length))
  }

  const submitCustom = () => {
    const check = validateTarget(custom)
    if (!check.ok) {
      setCustomError(check.message)
      return
    }
    setCustomError(null)
    applyTarget(check.value)
  }

  return (
    <section aria-label="Analysis workspace" className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <SectionTitle title="Analyse fixtures" hint="Choose how many fixtures to review, check the selection, then run the analysis. Upcoming matches are picked first." />

      <div className="flex flex-wrap items-end gap-2">
        <div role="group" aria-label="Target number of fixtures" className="flex flex-wrap items-center gap-2">
          {TARGET_PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={selection.target === n}
              onClick={() => applyTarget(n)}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold transition-colors ${
                selection.target === n ? 'border-brand bg-brand/15 text-brand' : 'border-control bg-surface-2 text-ink hover:border-ink'
              }`}
            >
              {n} fixtures
            </button>
          ))}
        </div>
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            submitCustom()
          }}
        >
          <label htmlFor={customId} className="flex flex-col gap-1.5 text-xs">
            <span className="text-muted">Custom number ({MIN_TARGET}–{MAX_TARGET})</span>
            <input
              id={customId}
              className={`${inputCls} w-28 py-2`}
              inputMode="numeric"
              autoComplete="off"
              value={custom}
              aria-invalid={customError ? true : undefined}
              aria-describedby={customError ? `${customId}-err` : undefined}
              onChange={(e) => {
                setCustom(e.target.value)
                if (customError) setCustomError(null)
              }}
            />
          </label>
          <Button type="submit">Set</Button>
        </form>
      </div>
      {customError && (
        <p id={`${customId}-err`} role="alert" className="mt-2 text-sm text-bad">
          {customError}
        </p>
      )}

      <dl aria-live="polite" className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ['Target', c.target],
          ['Selected', c.selected],
          ['Eligible', c.eligible],
          ['Remaining', c.remaining],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-xl border border-line bg-surface-2/50 p-3">
            <dt className="text-sm text-muted">{label}</dt>
            <dd key={String(value)} className="mp-pop mt-0.5 text-2xl font-bold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>

      {notice && (
        <p role="status" className="mt-3 text-sm text-muted">
          {notice}
        </p>
      )}
      {selection.full && (
        <p className="mt-3 text-sm text-muted">Target reached. Raise the target or remove a fixture to select another.</p>
      )}
      {c.shortfall > 0 && c.selected > 0 && (
        <p className="mt-3 text-sm text-muted">
          {c.eligible} eligible fixture{c.eligible === 1 ? '' : 's'} in this date range and these filters, {c.shortfall} fewer than your target of {c.target}. Only real fixtures are ever counted.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={onAnalyse} disabled={selectedMatches.length === 0 || analysing}>
          <BarChart3 className="h-4 w-4" aria-hidden /> {analysing ? 'Analysing…' : 'Analyse Selected Fixtures'}
        </Button>
        <Button onClick={() => applyTarget(selection.target)}>Select {selection.target} from this list</Button>
        <Button
          variant="ghost"
          disabled={selectedMatches.length === 0}
          onClick={() => {
            selection.clear()
            setNotice(null)
          }}
        >
          Clear all
        </Button>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Selected fixtures ({selectedMatches.length})</h3>
          {selectedMatches.length > 1 && (
            <button type="button" onClick={() => setDir((d) => (d === 'asc' ? 'desc' : 'asc'))} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted hover:text-ink">
              <ArrowDownUp className="h-4 w-4" aria-hidden /> Kickoff: {dir === 'asc' ? 'earliest first' : 'latest first'}
            </button>
          )}
        </div>
        {selectedMatches.length === 0 ? (
          <p className="text-sm text-muted">No fixtures selected yet. Pick a target above, or tick fixtures in the list below.</p>
        ) : (
          <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {selectedMatches.map((m) => {
              const label = `${teamName(m.homeTeamId)} v ${teamName(m.awayTeamId)}`
              return (
                <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{label}</span>
                    <span className="block truncate text-xs text-muted">
                      {getCompetition(m.competitionId)?.name ?? 'Unknown competition'} · {fmtFriendly(m.kickoff, tz)}
                    </span>
                  </span>
                  <button type="button" onClick={() => selection.remove(m.id)} aria-label={`Remove ${label} from the selection`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink">
                    <X className="h-4 w-4" aria-hidden />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </section>
  )
}

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowDown, ArrowUp, Info } from 'lucide-react'
import { useApp } from '@/state/AppState'
import { largestGap, sortRows, type AnalysisRow, type AnalysisRun, type SortDir, type SortKey } from '@/lib/analysisRun'
import { fmtFriendly, pct, timeAgo } from '@/lib/util'
import { Badge, InfoTip, QualityBadge, StatusBadge } from './ui'
import { LiveBadge } from './LiveBadge'

const COLS: { key: SortKey | null; label: string }[] = [
  { key: null, label: 'Match' },
  { key: 'kickoff', label: 'Kickoff' },
  { key: 'home', label: 'Model estimate (home / draw / away)' },
  { key: null, label: 'Market-implied, margin-adjusted (home / draw / away)' },
  { key: 'gap', label: 'Largest gap' },
  { key: 'completeness', label: 'Data' },
  { key: null, label: 'Notes' },
]

const outcomeWord = { home: 'home', draw: 'draw', away: 'away' } as const

/** The results of "Analyse Selected Fixtures". Every number is labelled as a model estimate or as a market figure. */
export function AnalysisResults({ run, saveSummary }: { run: AnalysisRun; saveSummary: string | null }) {
  const { tz } = useApp()
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'kickoff', dir: 'asc' })
  const rows = useMemo(() => sortRows(run.rows, sort.key, sort.dir), [run.rows, sort])
  const withEstimate = run.rows.filter((r) => r.forecast.available).length
  const withOdds = run.rows.filter((r) => r.market).length
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'kickoff' ? 'asc' : 'desc' }))

  return (
    <section aria-labelledby="results-title" className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <h2 id="results-title" className="text-[15px] font-semibold">
        Analysis results
      </h2>
      <p className="mt-1 text-sm text-muted" role="status">
        Analysed <strong className="text-ink">{run.rows.length}</strong> of {run.requested} selected fixture{run.requested === 1 ? '' : 's'} ·{' '}
        <strong className="text-ink">{withEstimate}</strong> with a model estimate · <strong className="text-ink">{withOdds}</strong> with market odds · data retrieved {timeAgo(run.dataFetchedAt)}.
      </p>
      {saveSummary && <p className="mt-1 text-sm text-muted">{saveSummary}</p>}

      {run.dataMode === 'demo' && <p className="mt-3 rounded-lg border border-warn/40 bg-warn/10 p-2.5 text-sm text-warn">These results use simulated demo data. The teams and results are made up.</p>}
      {withOdds === 0 && (
        <p className="mt-3 flex gap-2 rounded-lg border border-line bg-surface-2/40 p-2.5 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            {run.oddsStatus === 'not_in_plan'
              ? "No market odds are shown because the data provider says odds are not part of the current plan. Nothing has been estimated in their place, so there is nothing to compare the model with."
              : run.dataMode === 'demo'
                ? 'Demo data has no market odds, and none are invented, so only the model estimates are shown.'
                : 'The data provider supplied no market odds for these fixtures, so only the model estimates are shown.'}
          </span>
        </p>
      )}

      {run.skipped.length > 0 && (
        <ul className="mt-3 space-y-1 text-sm text-warn" aria-label="Fixtures that could not be analysed">
          {run.skipped.map((s) => (
            <li key={s.matchId} className="flex gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> Skipped {s.matchId}: {s.reason}
            </li>
          ))}
        </ul>
      )}

      <div className="relative mt-4 overflow-x-auto rounded-xl border border-line">
        <table className="w-full min-w-[980px] text-sm">
          <caption className="sr-only">Model estimates and market-implied probabilities for the selected fixtures</caption>
          <thead className="border-b border-line text-left text-xs text-muted">
            <tr>
              {COLS.map((c) => {
                const active = c.key !== null && sort.key === c.key
                return (
                  <th key={c.label} scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : c.key ? 'none' : undefined} className="px-3 py-3 font-medium">
                    {c.key ? (
                      <button type="button" onClick={() => toggle(c.key!)} className={`inline-flex items-center gap-1 rounded text-left font-medium hover:text-ink ${active ? 'text-ink' : ''}`}>
                        {c.label}
                        {active && (sort.dir === 'asc' ? <ArrowUp className="h-3.5 w-3.5" aria-hidden /> : <ArrowDown className="h-3.5 w-3.5" aria-hidden />)}
                        <span className="sr-only"> (sort)</span>
                      </button>
                    ) : (
                      c.label
                    )}
                    {c.label.startsWith('Model') && <InfoTip text="An independent statistical estimate (a Poisson goals model) built from each team's past results. It is an estimate, not a prediction, and it is not automatically more accurate than the market." />}
                    {c.label.startsWith('Market') && <InfoTip text="Decimal odds O imply a probability of 1 / O. Those add up to more than 100% because of the bookmaker's margin, so they are rescaled to add up to 100% here. That is one common convention, not the 'true' probability." />}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody className="mp-stagger divide-y divide-line align-top tabular-nums">
            {rows.map((r) => (
              <ResultRow key={r.match.id} row={r} tz={tz} />
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-muted">
        Model estimates are statistical estimates, not predictions or tips. Market-implied probabilities include the bookmaker's margin. A gap between the two shows only that two different estimates disagree. It does not show an opportunity or a likely profit.
      </p>
    </section>
  )
}

function Probs({ p, bold }: { p: { home: number; draw: number; away: number }; bold?: 'home' | 'draw' | 'away' }) {
  return (
    <span className="whitespace-nowrap">
      {(['home', 'draw', 'away'] as const).map((k, i) => (
        <span key={k}>
          {i > 0 && <span className="text-muted"> / </span>}
          <span className={bold === k ? 'font-semibold text-ink' : ''}>{pct(p[k])}</span>
        </span>
      ))}
    </span>
  )
}

function ResultRow({ row, tz }: { row: AnalysisRow; tz: string }) {
  const { forecast: f, market, difference } = row
  const gap = largestGap(difference)
  const label = `${row.homeName} v ${row.awayName}`
  return (
    <tr>
      <th scope="row" className="px-3 py-3 text-left font-medium">
        <Link to={`/matches/${encodeURIComponent(row.match.id)}`} className="hover:text-brand">
          {label}
        </Link>
        <span className="mt-0.5 block text-xs font-normal text-muted">{row.competitionName}</span>
      </th>
      <td className="px-3 py-3 text-muted">
        {fmtFriendly(row.match.kickoff, tz)}
        <span className="mt-1 block">{row.match.status === 'live' ? <LiveBadge match={row.match} /> : <StatusBadge status={row.match.status} />}</span>
      </td>
      <td className="px-3 py-3">
        {f.available ? (
          <>
            <Probs p={f.outcome} />
            <span className="mt-0.5 block text-xs text-muted">Model estimate</span>
          </>
        ) : (
          <span className="text-warn">Not enough data</span>
        )}
      </td>
      <td className="px-3 py-3">
        {market ? (
          <>
            <Probs p={market.marginAdjusted} />
            <span className="mt-0.5 block text-xs text-muted">
              Odds {market.source}, margin {pct(market.margin, 1)}
            </span>
          </>
        ) : (
          <span className="text-muted">No odds</span>
        )}
      </td>
      <td className="px-3 py-3">
        {gap ? (
          <span>
            {gap.points > 0 ? '+' : '−'}
            {Math.abs(gap.points).toFixed(1)} points <span className="text-muted">({outcomeWord[gap.outcome]})</span>
            <span className="mt-0.5 block text-xs text-muted">model minus market</span>
          </span>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
      <td className="px-3 py-3">
        {f.available ? (
          <>
            <QualityBadge quality={f.quality} />
            <span className="mt-1 block text-xs text-muted">{pct(f.dataCompleteness)} of the history we want</span>
          </>
        ) : (
          <Badge tone="warn">Insufficient</Badge>
        )}
      </td>
      <td className="px-3 py-3">
        <details>
          <summary className="cursor-pointer text-brand">{row.notes.length} note{row.notes.length === 1 ? '' : 's'}</summary>
          <ul className="mt-2 w-72 space-y-1.5 text-xs leading-relaxed text-muted">
            {row.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </details>
      </td>
    </tr>
  )
}

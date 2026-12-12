import { useMemo } from 'react'
import type { Dataset, SavedForecast } from '@/domain/types'
import { calibrationBins, summarisePerformance, type PerformanceSummary } from '@/engine/evaluation'
import { backtest } from '@/engine/history'
import { MODEL_VERSION } from '@/engine/model'
import { fmtKickoff, num, pct } from '@/lib/util'
import { InfoTip, SectionTitle } from './ui'

function period(rows: SavedForecast[], tz: string): string {
  const ev = rows.filter((r) => r.evaluation)
  if (!ev.length) return '—'
  const times = ev.map((r) => Date.parse(r.kickoff)).sort((a, b) => a - b)
  return `${fmtKickoff(new Date(times[0]).toISOString(), tz, { dateOnly: true })} to ${fmtKickoff(new Date(times[times.length - 1]).toISOString(), tz, { dateOnly: true })}`
}

function Line({ label, perf, per }: { label: string; perf: PerformanceSummary; per: string }) {
  if (perf.n === 0) return <p className="text-sm text-muted">{label}: nothing to evaluate yet.</p>
  const better = perf.meanBrier !== null && perf.baselineBrier !== null && perf.meanBrier < perf.baselineBrier
  return (
    <p className="text-sm">
      <strong>{label}:</strong> <span className="tabular-nums">{perf.n}</span> forecasts evaluated ({per}). Brier score{' '}
      <strong className="tabular-nums">{num(perf.meanBrier, 3)}</strong> against <span className="tabular-nums">{num(perf.baselineBrier, 3)}</span> for simply using average results
      {perf.meanBrier !== null && perf.baselineBrier !== null ? (better ? ' (better than that baseline)' : ' (not better than that baseline)') : ''}. The most likely outcome happened{' '}
      <strong className="tabular-nums">{perf.accuracy === null ? '—' : pct(perf.accuracy)}</strong>
      {perf.accuracyCi ? ` of the time (95% range ${pct(perf.accuracyCi[0])} to ${pct(perf.accuracyCi[1])})` : ''}.
      {perf.n < 30 && <span className="text-warn"> That is a small sample, so these figures can swing a lot.</span>}
    </p>
  )
}

/**
 * How well has the model done? Two clearly separate things:
 *  - saved forecasts: made BEFORE kickoff, kept unchanged, then checked against the verified result (a real record);
 *  - backtest: the same model re-run on finished matches using only pre-kickoff data (a diagnostic, not a live record).
 * Numbers are never shown without how many forecasts and which period they cover.
 */
export function TrackRecord({ dataset, forecasts, tz }: { dataset: Dataset; forecasts: SavedForecast[]; tz: string }) {
  const saved = useMemo(() => forecasts.filter((f) => f.kind === 'saved'), [forecasts])
  const savedPerf = summarisePerformance(saved)
  const bt = useMemo(() => backtest(dataset, { limit: 200 }), [dataset])
  const btPerf = summarisePerformance(bt)
  const waiting = saved.filter((f) => !f.evaluation).length
  const bins = useMemo(() => calibrationBins(bt, 10).filter((b) => b.observed !== null), [bt])

  return (
    <section id="track-record" aria-labelledby="track-title" className="mb-4 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <SectionTitle title="Model track record" hint={`How the model (${MODEL_VERSION}) has performed. Lower Brier scores are better.`} action={<InfoTip text="The Brier score rewards honest probabilities, not just right answers. 0 is perfect; always saying 33% for each result scores about 0.67. Football is unpredictable, so even good models are only right about half the time." />} />
      <div className="space-y-3">
        <Line label="Your saved forecasts (made before kickoff)" perf={savedPerf} per={period(saved, tz)} />
        {saved.length > 0 && <p className="text-sm text-muted">{waiting} saved forecast{waiting === 1 ? ' is' : 's are'} still waiting for a verified final result.</p>}
        {saved.length === 0 && <p className="text-sm text-muted">Run an analysis on upcoming fixtures to start a record. Each forecast is saved in this browser before kickoff and checked against the real result afterwards.</p>}
        <Line label="Backtest (a diagnostic, not a live record)" perf={btPerf} per={period(bt, tz)} />
        <p className="text-xs leading-relaxed text-muted">
          A backtest re-runs the model on finished matches using only information from before each kickoff. It is not a live record, because the model was built knowing this data. It is never stored or mixed with your saved forecasts.
          {dataset.mode === 'demo' && ' Here the underlying results are simulated.'}
        </p>
      </div>

      {bins.length >= 3 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium text-brand">Calibration (backtest): when the model says X%, how often did it happen?</summary>
          <table className="mt-2 w-full max-w-md text-left tabular-nums">
            <caption className="sr-only">Predicted probability versus how often it happened, across the backtest</caption>
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="py-1 pr-3 font-medium">Said (approx.)</th>
                <th scope="col" className="py-1 pr-3 font-medium">Happened</th>
                <th scope="col" className="py-1 font-medium">Cases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bins.map((b) => (
                <tr key={b.predicted}>
                  <td className="py-1 pr-3">{pct(b.predicted)}</td>
                  <td className="py-1 pr-3">{pct(b.observed as number, 1)}</td>
                  <td className="py-1">{b.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  )
}

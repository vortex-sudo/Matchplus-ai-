import type { CSSProperties } from 'react'
import { Badge, Crest, FormPills, ProbBar } from '@/components/ui'
import { FixtureRowView } from '@/components/FixtureRow'
import { num } from '@/lib/util'
import type { PreviewData } from './previewData'

function GoalsRow({ label, home, away, max, delay }: { label: string; home: number | null; away: number | null; max: number; delay: number }) {
  const w = (v: number | null) => `${Math.min(100, ((v ?? 0) / max) * 100)}%`
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-semibold tabular-nums">{num(home)}</span>
        <span className="text-muted">{label}</span>
        <span className="font-semibold tabular-nums">{num(away)}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex justify-end overflow-hidden rounded-full bg-surface-2">
          <div className="mp-grow-x h-1.5 rounded-full bg-brand" style={{ width: w(home), transformOrigin: 'right center', '--d': `${delay}ms` } as CSSProperties} />
        </div>
        <div className="overflow-hidden rounded-full bg-surface-2">
          <div className="mp-grow-x h-1.5 rounded-full bg-cyan" style={{ width: w(away), '--d': `${delay + 120}ms` } as CSSProperties} />
        </div>
      </div>
    </div>
  )
}

/** A small, accurate picture of the app: the real fixture row and the real analysis facts, on simulated demo data. */
export function AppPreview({ data }: { data: PreviewData }) {
  const { row, homeStats, awayStats, forecast } = data.featured
  const max = Math.max(3, homeStats.perMatchFor ?? 0, awayStats.perMatchFor ?? 0, homeStats.perMatchAgainst ?? 0, awayStats.perMatchAgainst ?? 0)
  return (
    <figure className="mp-rise relative mx-auto w-full max-w-5xl" style={{ '--d': '1100ms' } as CSSProperties}>
      <div aria-hidden className="absolute -inset-4 -z-10 rounded-[2rem] bg-brand/10 blur-3xl" />
      <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-4 py-2.5 text-sm">
          <span className="font-medium">Fixtures</span>
          <Badge tone="warn">Simulated example: fictional teams and results</Badge>
        </div>

        <div className="grid gap-px bg-line lg:grid-cols-5">
          <div className="bg-surface lg:col-span-3">
            <h2 className="border-b border-line bg-surface-2/40 px-4 py-2.5 text-sm font-semibold">{data.competitionName}</h2>
            <div className="divide-y divide-line">
              {data.rows.map((r, i) => (
                <div key={r.match.id} className="mp-in" style={{ '--d': `${1300 + i * 110}ms` } as CSSProperties}>
                  <FixtureRowView match={r.match} home={r.home} away={r.away} homeForm={r.homeForm} awayForm={r.awayForm} tz="UTC" noLink />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 bg-surface p-5 lg:col-span-2">
            <h2 className="text-[15px] font-semibold">Match analysis</h2>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
              {[
                [row.home, row.homeForm],
                [row.away, row.awayForm],
              ].map(([team, form], i) => (
                <div key={i} className={`flex flex-col items-center gap-1.5 ${i === 1 ? 'col-start-3' : ''}`}>
                  <Crest name={(team as typeof row.home).name} shortName={(team as typeof row.home).shortName} size="lg" />
                  <span className="text-sm font-bold">{(team as typeof row.home).name}</span>
                  <FormPills results={form as typeof row.homeForm} />
                </div>
              ))}
              <span className="col-start-2 row-start-1 text-sm text-muted">vs</span>
            </div>
            <div className="space-y-3 pt-1">
              <p className="text-sm text-muted">Last five matches, per match</p>
              <GoalsRow label="Goals scored" home={homeStats.perMatchFor} away={awayStats.perMatchFor} max={max} delay={1700} />
              <GoalsRow label="Goals conceded" home={homeStats.perMatchAgainst} away={awayStats.perMatchAgainst} max={max} delay={1850} />
            </div>
            {forecast.available && (
              <div className="space-y-2 border-t border-line pt-4">
                <p className="text-sm text-muted">Independent model estimate (not a prediction)</p>
                <ProbBar probs={forecast.outcome} homeLabel={row.home.name} awayLabel={row.away.name} animate />
              </div>
            )}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm text-muted">Built with the app's real components. The teams and results shown here are simulated.</figcaption>
    </figure>
  )
}

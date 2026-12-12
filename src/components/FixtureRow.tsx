import { Link } from 'react-router-dom'
import type { Dataset, Match, OddsSnapshot, Team } from '@/domain/types'
import { pickOdds } from '@/engine/odds'
import type { FormResult } from '@/engine/form'
import { recentForm } from '@/engine/form'
import { useApp } from '@/state/AppState'
import { fmtFriendly, fmtKickoff } from '@/lib/util'
import { Crest, FormDots, StatusBadge } from './ui'
import { LiveBadge } from './LiveBadge'

export function formResults(teamId: string, dataset: Dataset, before: string): FormResult[] {
  return recentForm(teamId, dataset, before, 5).map((e) => e.result).reverse()
}

export interface FixtureRowViewProps {
  match: Match
  home?: Team
  away?: Team
  homeForm: FormResult[]
  awayForm: FormResult[]
  tz: string
  /** show the date as well as the time (used when several days are listed) */
  showDate?: boolean
  /** link target; defaults to the match-analysis page */
  href?: string
  /** hide the analysis link (used by the landing-page preview, whose matches are simulated) */
  noLink?: boolean
  /** market odds for this match, only if the provider supplied them */
  odds?: OddsSnapshot
  /** omit onToggle to hide the selection checkbox (e.g. on the landing page) */
  selected?: boolean
  onToggle?: () => void
  selectDisabled?: boolean
}

/** One fixture: teams, recent form, kickoff time, status and a link to the analysis. Purely presentational. */
export function FixtureRowView({ match, home, away, homeForm, awayForm, tz, showDate, href, noLink = false, odds, selected = false, onToggle, selectDisabled = false }: FixtureRowViewProps) {
  const hName = home?.name ?? 'Unknown team'
  const aName = away?.name ?? 'Unknown team'
  const hasScore = (match.status === 'finished' || match.status === 'live') && match.score
  const label = `${hName} v ${aName}`
  return (
    <article aria-label={label} className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2 px-3 py-3 sm:grid-cols-[auto_1fr_auto_1fr_auto_auto]">
      {onToggle ? (
        <input type="checkbox" checked={selected} onChange={onToggle} disabled={selectDisabled && !selected} aria-label={`Select ${label} for analysis`} className="row-span-2 sm:row-span-1" />
      ) : (
        <span aria-hidden className="row-span-2 w-0 sm:row-span-1" />
      )}
      <div className="flex min-w-0 items-center gap-2.5">
        <Crest name={hName} shortName={home?.shortName} url={home?.crestUrl} size="md" />
        <span className="truncate text-[15px] font-semibold">{hName}</span>
        <FormDots results={homeForm} />
      </div>
      <span className="text-center text-xs text-muted">
        {hasScore ? (
          <strong className="text-base tabular-nums text-ink" aria-label={`Score ${match.score!.home} to ${match.score!.away}`}>
            {match.score!.home} – {match.score!.away}
          </strong>
        ) : (
          'vs'
        )}
      </span>
      <div className="col-start-2 flex min-w-0 items-center gap-2.5 sm:col-start-auto">
        <Crest name={aName} shortName={away?.shortName} url={away?.crestUrl} size="md" />
        <span className="truncate text-[15px] font-semibold">{aName}</span>
        <FormDots results={awayForm} />
      </div>
      <div className="col-start-3 row-start-1 flex flex-col items-end gap-1 sm:col-start-auto sm:row-start-auto">
        <time dateTime={match.kickoff} className="text-sm tabular-nums text-muted">
          {showDate ? fmtFriendly(match.kickoff, tz) : fmtKickoff(match.kickoff, tz, { timeOnly: true })}
        </time>
        {match.status === 'live' ? <LiveBadge match={match} /> : <StatusBadge status={match.status} />}
      </div>
      {noLink ? (
        <span aria-hidden className="hidden w-0 sm:block" />
      ) : (
        <Link
          to={href ?? `/matches/${encodeURIComponent(match.id)}`}
          aria-label={`Open analysis: ${label}`}
          className="col-start-3 row-start-2 rounded-lg border border-brand/40 px-4 py-2 text-center text-sm font-medium text-brand hover:bg-brand/10 sm:col-start-auto sm:row-start-auto"
        >
          Analysis
        </Link>
      )}
      {odds && (
        <p className="col-span-full -mt-1 pl-1 text-xs text-muted sm:pl-9">
          Market odds ({odds.source}, decimal, home / draw / away): <span className="tabular-nums text-ink">{odds.home.toFixed(2)} / {odds.draw.toFixed(2)} / {odds.away.toFixed(2)}</span>
        </p>
      )}
    </article>
  )
}

/** The same row, wired to the loaded data (names, crests, form, time zone). */
export function FixtureRow({
  match,
  dataset,
  showDate,
  selected,
  onToggle,
  selectDisabled,
}: {
  match: Match
  dataset: Dataset
  showDate?: boolean
  selected?: boolean
  onToggle?: () => void
  selectDisabled?: boolean
}) {
  const { getTeam, tz } = useApp()
  return (
    <FixtureRowView
      match={match}
      home={getTeam(match.homeTeamId)}
      away={getTeam(match.awayTeamId)}
      homeForm={formResults(match.homeTeamId, dataset, match.kickoff)}
      awayForm={formResults(match.awayTeamId, dataset, match.kickoff)}
      tz={tz}
      showDate={showDate}
      odds={pickOdds(dataset, match.id)}
      selected={selected}
      onToggle={onToggle}
      selectDisabled={selectDisabled}
    />
  )
}

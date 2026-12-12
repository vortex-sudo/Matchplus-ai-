import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import type { Dataset, Match } from '@/domain/types'
import { useApp } from '@/state/AppState'
import { WithData } from '@/components/WithData'
import { FixtureRow } from '@/components/FixtureRow'
import { LiveBadge } from '@/components/LiveBadge'
import { Button, Card, Crest, EmptyState, PageHeader } from '@/components/ui'
import { startedButNotReported } from '@/engine/live'
import { useNow } from '@/lib/useNow'
import { timeAgo } from '@/lib/util'

export function LiveScores() {
  return <WithData>{(d) => <LiveInner dataset={d} />}</WithData>
}

function LiveInner({ dataset }: { dataset: Dataset }) {
  const { getTeam, getCompetition, refreshLive, liveError } = useApp()
  const now = useNow(30_000)

  const live = useMemo(() => dataset.matches.filter((m) => m.status === 'live'), [dataset])
  const groups = useMemo(() => {
    const map = new Map<string, Match[]>()
    for (const m of live) map.set(m.competitionId, [...(map.get(m.competitionId) ?? []), m])
    return [...map.entries()]
  }, [live])
  const waiting = useMemo(() => startedButNotReported(dataset, now), [dataset, now])
  const upcoming = useMemo(
    () => dataset.matches.filter((m) => m.status === 'scheduled' && Date.parse(m.kickoff) > now.getTime()).slice(0, 5),
    [dataset, now],
  )
  // Final results: matches the provider reports as finished, with a verified full-time score. Most recent first.
  const finals = useMemo(
    () =>
      dataset.matches
        .filter((m) => m.status === 'finished' && m.score && Date.parse(m.kickoff) <= now.getTime())
        .sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff))
        .slice(0, 8),
    [dataset, now],
  )
  const hasStats = live.some((m) => dataset.stats.some((s) => s.matchId === m.id))
  const isDemo = dataset.mode === 'demo'
  const updated = dataset.liveUpdatedAt ?? dataset.fetchedAt

  return (
    <>
      <PageHeader title="Live Scores" subtitle="Matches in play right now, from the connected data source." />

      {isDemo ? (
        <p role="note" className="mb-4 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          You are viewing simulated demo data, which never contains live matches, so nothing here can be live. To see real live scores, connect a football data provider (see the README).
        </p>
      ) : (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-3 sm:p-4">
          <p className="text-sm text-muted">
            Scores updated <strong className="text-ink">{timeAgo(updated, now.getTime())}</strong>. They refresh automatically every minute while a match is on. The free data plan can lag the real match, so check the clock on the broadcast if it matters.
          </p>
          <Button onClick={() => void refreshLive()}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Refresh scores
          </Button>
        </div>
      )}
      {liveError && (
        <p role="alert" className="mb-4 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          Couldn't refresh just now ({liveError}). Showing the last update.
        </p>
      )}

      {live.length > 0 ? (
        <div className="space-y-4">
          {groups.map(([cid, ms]) => (
            <section key={cid} aria-label={getCompetition(cid)?.name ?? 'Competition'}>
              <h2 className="mb-2 text-sm font-semibold text-muted">{getCompetition(cid)?.name ?? 'Unknown competition'}</h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {ms.map((m) => {
                  const h = getTeam(m.homeTeamId)
                  const a = getTeam(m.awayTeamId)
                  return (
                    <li key={m.id}>
                      <Card>
                        <div className="mb-3 flex items-center justify-between">
                          <LiveBadge match={m} />
                          <Link to={`/matches/${encodeURIComponent(m.id)}`} className="text-sm text-brand underline" aria-label={`Match analysis: ${h?.name ?? 'Home'} v ${a?.name ?? 'Away'}`}>
                            Match analysis
                          </Link>
                        </div>
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                          <div className="flex flex-col items-center gap-1.5 text-center">
                            <Crest name={h?.name ?? 'Home'} shortName={h?.shortName} url={h?.crestUrl} size="md" />
                            <span className="text-sm font-semibold">{h?.name ?? 'Unknown team'}</span>
                          </div>
                          <p className="text-3xl font-bold tabular-nums" aria-label={m.score ? `Score ${m.score.home} to ${m.score.away}` : 'Score not available'}>
                            {m.score ? `${m.score.home} – ${m.score.away}` : '–'}
                          </p>
                          <div className="flex flex-col items-center gap-1.5 text-center">
                            <Crest name={a?.name ?? 'Away'} shortName={a?.shortName} url={a?.crestUrl} size="md" />
                            <span className="text-sm font-semibold">{a?.name ?? 'Unknown team'}</span>
                          </div>
                        </div>
                      </Card>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
          {!hasStats && <p className="text-sm text-muted">Live statistics such as shots and possession are not provided by this data source, so only the score, status and match time are shown.</p>}
        </div>
      ) : (
        !isDemo && (
          <EmptyState
            title="No matches are in play right now"
            body="When a match kicks off in the competitions we cover, it appears here with its score and match time."
          />
        )
      )}

      {!isDemo && waiting.length > 0 && (
        <section aria-labelledby="waiting-title" className="mt-6">
          <h2 id="waiting-title" className="mb-1 text-[15px] font-semibold">
            Kicked off, not yet reported live
          </h2>
          <p className="mb-2 text-sm text-muted">These matches have passed their kickoff time but the data source still lists them as scheduled. It may be running late.</p>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line">
            {waiting.map((m) => (
              <FixtureRow key={m.id} match={m} dataset={dataset} showDate />
            ))}
          </div>
        </section>
      )}

      {finals.length > 0 && (
        <section aria-labelledby="finals-title" className="mt-6">
          <h2 id="finals-title" className="mb-1 text-[15px] font-semibold">
            Recent final results
          </h2>
          <p className="mb-2 text-sm text-muted">
            {isDemo ? 'Simulated results from demo data.' : 'Full-time scores for matches the data provider reports as finished.'}
          </p>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {finals.map((m) => (
              <FixtureRow key={m.id} match={m} dataset={dataset} showDate />
            ))}
          </div>
        </section>
      )}

      {live.length === 0 && upcoming.length > 0 && (
        <section aria-labelledby="next-title" className="mt-6">
          <h2 id="next-title" className="mb-2 text-[15px] font-semibold">
            Next kickoffs
          </h2>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface divide-y divide-line">
            {upcoming.map((m) => (
              <FixtureRow key={m.id} match={m} dataset={dataset} showDate />
            ))}
          </div>
        </section>
      )}
    </>
  )
}

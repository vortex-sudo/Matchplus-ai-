import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, ArrowLeft, Info } from 'lucide-react'
import type { Dataset, HeadToHeadMeeting, Match } from '@/domain/types'
import { useApp } from '@/state/AppState'
import { WithData } from '@/components/WithData'
import { LiveBadge } from '@/components/LiveBadge'
import { Badge, Button, Card, Crest, EmptyState, FormPills, InfoTip, SectionTitle, StatusBadge, useDocumentTitle } from '@/components/ui'
import { ProviderError } from '@/data/provider'
import { recentForm, summarise, type FormEntry, type TeamSummary } from '@/engine/form'
import { forecastMatch } from '@/engine/model'
import { compareWithMarket, pickOdds } from '@/engine/odds'
import { ModelSection, OddsSection } from '@/components/MarketAndModel'
import { dataNotes, EXPLAIN, headToHeadFromDataset, recordSentence, reliableXg, summariseHeadToHead, type H2HState } from '@/lib/matchFacts'
import { CHART } from '@/lib/theme'
import { fmtFriendly, fmtKickoff, num, timeAgo } from '@/lib/util'

export function MatchAnalysis() {
  const { matchId = '' } = useParams()
  return <WithData>{(d) => <Inner dataset={d} matchId={decodeURIComponent(matchId)} />}</WithData>
}

function Inner({ dataset, matchId }: { dataset: Dataset; matchId: string }) {
  const { getMatch } = useApp()
  const match = getMatch(matchId)
  if (!match) {
    return (
      <EmptyState
        title="Match not found"
        body="This match isn't in the current data source. It may have been removed, or you may be viewing a different data mode."
        action={
          <Link to="/fixtures" className="text-brand underline">
            Back to fixtures
          </Link>
        }
      />
    )
  }
  return <MatchView match={match} dataset={dataset} />
}

function MatchView({ match, dataset }: { match: Match; dataset: Dataset }) {
  const { getTeam, getCompetition, tz, loadHeadToHead } = useApp()
  const home = getTeam(match.homeTeamId)
  const away = getTeam(match.awayTeamId)
  const hName = home?.name ?? 'Unknown team'
  const aName = away?.name ?? 'Unknown team'
  const comp = getCompetition(match.competitionId)
  useDocumentTitle(`${hName} v ${aName}`)

  // Only matches played BEFORE this one kicked off are used, so a finished match shows what was known beforehand.
  const homeAll = useMemo(() => recentForm(match.homeTeamId, dataset, match.kickoff, 60), [match, dataset])
  const awayAll = useMemo(() => recentForm(match.awayTeamId, dataset, match.kickoff, 60), [match, dataset])
  const home5 = homeAll.slice(0, 5)
  const away5 = awayAll.slice(0, 5)
  const homeAtHome = homeAll.filter((e) => e.venue === 'H').slice(0, 5)
  const awayAway = awayAll.filter((e) => e.venue === 'A').slice(0, 5)
  const hs = summarise(home5)
  const as = summarise(away5)
  const hHome = summarise(homeAtHome)
  const aAway = summarise(awayAway)

  // Head-to-head: from the data source when it offers it, otherwise from the matches already loaded.
  const localH2H = useMemo(() => headToHeadFromDataset(match, dataset), [match, dataset])
  const [h2h, setH2h] = useState<H2HState>({ status: 'loading' })
  const [h2hTry, setH2hTry] = useState(0)
  useEffect(() => {
    const before = (ms: HeadToHeadMeeting[]) => ms.filter((m) => m.id !== match.id && Date.parse(m.kickoff) < Date.parse(match.kickoff))
    if (!loadHeadToHead) {
      setH2h({ status: 'ready', meetings: localH2H })
      return
    }
    let cancelled = false
    setH2h({ status: 'loading' })
    loadHeadToHead(match.id)
      .then((ms) => !cancelled && setH2h({ status: 'ready', meetings: before(ms) }))
      .catch((e: unknown) => {
        if (cancelled) return
        const kind = e instanceof ProviderError ? e.kind : undefined
        const reason = kind === 'rate_limited' ? 'rate_limited' : kind === 'not_available' ? 'not_available' : 'error'
        setH2h(localH2H.length ? { status: 'ready', meetings: localH2H } : { status: 'unavailable', reason })
      })
    return () => {
      cancelled = true
    }
    // refetch only when the match changes, not on every live-score update
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [match.id, match.kickoff, loadHeadToHead, h2hTry])

  const h2hSummary = h2h.status === 'ready' ? summariseHeadToHead(h2h.meetings.slice(0, 10), match.homeTeamId, match.awayTeamId) : null
  const homeXg = reliableXg(match.homeTeamId, dataset)
  const awayXg = reliableXg(match.awayTeamId, dataset)
  const notes = dataNotes({ match, dataset, homeName: hName, awayName: aName, homeAll, awayAll, h2h })

  // Market odds (only if the provider supplied them) and the independent model estimate.
  const market = useMemo(() => compareWithMarket(pickOdds(dataset, match.id), { kickoff: match.kickoff, status: match.status }), [dataset, match])
  const forecast = useMemo(() => forecastMatch(match, dataset), [match, dataset])

  const chart = [
    { name: 'Goals scored per match', [hName]: hs.perMatchFor ?? 0, [aName]: as.perMatchFor ?? 0 },
    { name: 'Goals conceded per match', [hName]: hs.perMatchAgainst ?? 0, [aName]: as.perMatchAgainst ?? 0 },
  ]

  return (
    <>
      <Link to="/fixtures" className="mb-2 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Fixtures
      </Link>
      <h1 className="sr-only">
        {hName} v {aName}
      </h1>

      {/* Match overview */}
      <Card className="mb-4">
        <div className="mb-4 flex flex-wrap items-center gap-2 text-sm text-muted">
          <span>{comp?.name ?? 'Unknown competition'}</span>
          {match.status === 'live' ? <LiveBadge match={match} /> : <StatusBadge status={match.status} />}
          {dataset.mode === 'demo' && <Badge tone="warn">Simulated demo data</Badge>}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
          <TeamBlock name={hName} short={home?.shortName} crest={home?.crestUrl} form={home5} />
          <div className="text-center">
            {match.score ? <p className="text-3xl font-bold tabular-nums">{match.score.home} – {match.score.away}</p> : <p className="text-lg font-medium text-muted">vs</p>}
            <p className="mt-1 text-sm text-muted">{match.status === 'live' ? `Score updated ${timeAgo(match.updatedAt)}` : fmtFriendly(match.kickoff, tz)}</p>
          </div>
          <TeamBlock name={aName} short={away?.shortName} crest={away?.crestUrl} form={away5} />
        </div>
        <dl className="mt-5 grid gap-x-8 gap-y-1.5 border-t border-line pt-4 text-sm sm:grid-cols-3">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Kickoff</dt>
            <dd>{fmtKickoff(match.kickoff, tz)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Data source</dt>
            <dd>{dataset.mode === 'demo' ? 'Simulated demo data' : dataset.source}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Data retrieved</dt>
            <dd>{timeAgo(dataset.fetchedAt)}</dd>
          </div>
        </dl>
        {match.status === 'live' && (
          <p className="mt-3 text-sm text-muted">
            This match is in play. See all live matches on the <Link to="/live" className="text-brand underline">Live Scores</Link> screen.
          </p>
        )}
      </Card>

      {/* Jump links between the four sections. Sticky so the reader can always move on. */}
      <nav aria-label="On this page" className="sticky top-0 z-20 mt-4 flex gap-1 overflow-x-auto border-b border-line bg-bg/95 py-2 backdrop-blur">
        {[
          ['#odds', 'Odds'],
          ['#form', 'Form and statistics'],
          ['#explain', 'Explanation'],
        ].map(([href, label]) => (
          <a key={href} href={href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink">
            {label}
          </a>
        ))}
      </nav>

      {/* Section C: odds and market information, directly below the match header */}
      <div id="odds" className="mp-anchor mt-6 mp-rise">
        <OddsSection market={market} dataset={dataset} />
      </div>

      {/* Section B: form and statistics */}
      <h2 id="form" className="mp-anchor mb-1 mt-10 text-lg font-bold tracking-tight">
        Form and statistics
      </h2>
      <p className="mb-4 max-w-prose text-sm leading-relaxed text-muted">Counted from each team&apos;s completed matches before this fixture: recent results, home and away form, goals and head-to-head.</p>
      <div className="mp-stagger space-y-5">
        {/* Recent results */}
        <section aria-labelledby="recent-title" className="grid gap-4 lg:grid-cols-2">
          <h2 id="recent-title" className="sr-only">
            Recent results
          </h2>
          {[
            { name: hName, entries: home5, s: hs },
            { name: aName, entries: away5, s: as },
          ].map((t) => (
            <Card key={t.name}>
              <SectionTitle title={`${t.name}: recent results`} hint={`${t.s.wins} won, ${t.s.draws} drawn, ${t.s.losses} lost`} action={<InfoTip text={EXPLAIN.form} />} />
              <FormList entries={t.entries} />
            </Card>
          ))}
        </section>

        {/* Home and away form */}
        <section aria-labelledby="venue-title">
          <h2 id="venue-title" className="mb-3 text-[15px] font-semibold">
            Home and away form
            <InfoTip text="Teams often play differently at home and away, so this looks at each team only in the venue it plays at in this match." />
          </h2>
          <div className="grid gap-4 lg:grid-cols-2">
            <VenueCard title={`${hName} at home`} help={EXPLAIN.homeForm} entries={homeAtHome} summary={hHome} empty={`${hName} has no completed home matches in the data.`} />
            <VenueCard title={`${aName} away`} help={EXPLAIN.awayForm} entries={awayAway} summary={aAway} empty={`${aName} has no completed away matches in the data.`} />
          </div>
        </section>

        {/* Goals scored and conceded */}
        <Card>
          <SectionTitle title="Goals scored and conceded" hint="Averages over each team's last five completed matches." />
          <div className="h-56 w-full">
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ left: -16, right: 8 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="name" stroke={CHART.axis} fontSize={12} />
                <YAxis stroke={CHART.axis} fontSize={12} allowDecimals />
                <Tooltip contentStyle={{ background: CHART.surface, border: `1px solid ${CHART.grid}`, borderRadius: 8 }} />
                <Legend />
                <Bar dataKey={hName} fill={CHART.brand} radius={[4, 4, 0, 0]} />
                <Bar dataKey={aName} fill={CHART.cyan} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="mt-4 w-full text-sm">
            <caption className="sr-only">Goals scored and conceded by each team</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="pb-2 font-medium">Statistic</th>
                <th scope="col" className="pb-2 text-right font-medium">{hName}</th>
                <th scope="col" className="pb-2 text-right font-medium">{aName}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line tabular-nums">
              <StatRow label="Goals scored per match" help={EXPLAIN.goalsScored} a={num(hs.perMatchFor)} b={num(as.perMatchFor)} />
              <StatRow label="Goals conceded per match" help={EXPLAIN.goalsConceded} a={num(hs.perMatchAgainst)} b={num(as.perMatchAgainst)} />
              <StatRow label="Clean sheets" help={EXPLAIN.cleanSheets} a={`${hs.cleanSheets} of ${hs.played}`} b={`${as.cleanSheets} of ${as.played}`} />
              <StatRow label={`${hName} at home: scored / conceded per match`} a={hHome.played ? `${num(hHome.perMatchFor)} / ${num(hHome.perMatchAgainst)}` : '—'} b="" />
              <StatRow label={`${aName} away: scored / conceded per match`} a="" b={aAway.played ? `${num(aAway.perMatchFor)} / ${num(aAway.perMatchAgainst)}` : '—'} />
            </tbody>
          </table>
        </Card>

        {/* Head-to-head */}
        <Card>
          <SectionTitle title="Head-to-head" hint="Past meetings between these two teams." action={<InfoTip text={EXPLAIN.headToHead} />} />
          <H2HBlock state={h2h} summary={h2hSummary} hName={hName} aName={aName} tz={tz} onRetry={() => setH2hTry((n) => n + 1)} />
        </Card>

        {/* Team statistics */}
        <Card>
          <SectionTitle title="Team statistics" action={<InfoTip text={EXPLAIN.xg} />} />
          {homeXg !== null && awayXg !== null ? (
            <table className="w-full text-sm">
              <caption className="sr-only">Average expected goals per match</caption>
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th scope="col" className="pb-2 font-medium">Statistic</th>
                  <th scope="col" className="pb-2 text-right font-medium">{hName}</th>
                  <th scope="col" className="pb-2 text-right font-medium">{aName}</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                <StatRow label="Expected goals (xG) per match" help={EXPLAIN.xg} a={num(homeXg)} b={num(awayXg)} />
              </tbody>
            </table>
          ) : (
            <p className="flex gap-2 text-sm text-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>
                Shots, possession and expected goals (xG) are not available from this data source, so they are not shown. Goals scored and conceded, above, are the statistics we can count from results.
              </span>
            </p>
          )}
        </Card>

      </div>

      {/* Section D: analysis explanation. Counted facts first, then the separate, labelled model estimate, then limits. */}
      <h2 id="explain" className="mp-anchor mb-1 mt-10 text-lg font-bold tracking-tight">
        Analysis explanation
      </h2>
      <p className="mb-4 max-w-prose text-sm leading-relaxed text-muted">Verified results are kept separate from the model estimate, which is labelled as an estimate and is not a prediction.</p>
      <div className="mp-stagger space-y-5">
        <Card>
          <SectionTitle title="In plain English" hint="Counted from the results in the data. The model estimate below is separate and labelled as an estimate." />
          <ul className="max-w-prose space-y-3 text-[15px] leading-relaxed">
            <li>{recordSentence(hName, hs)}</li>
            <li>{recordSentence(aName, as)}</li>
            {hHome.played > 0 && <li>{recordSentence(`At home, ${hName}`, hHome, 'home')}</li>}
            {aAway.played > 0 && <li>{recordSentence(`Away from home, ${aName}`, aAway, 'away')}</li>}
            {h2hSummary && h2hSummary.meetings > 0 && (
              <li>
                In their last {h2hSummary.meetings} meeting{h2hSummary.meetings === 1 ? '' : 's'}, {hName} won {h2hSummary.homeTeamWins}, {aName} won {h2hSummary.awayTeamWins} and {h2hSummary.draws} {h2hSummary.draws === 1 ? 'was' : 'were'} drawn.
              </li>
            )}
          </ul>
        </Card>
        <ModelSection forecast={forecast} homeName={hName} awayName={aName} market={market} started={match.status !== 'scheduled'} />

        {/* Data freshness and missing information */}
        <Card>
          <SectionTitle title="Data freshness and missing information" />
          <ul className="space-y-2">
            {notes.map((n, i) => (
              <li key={i} className={`flex gap-2 text-sm ${n.level === 'warning' ? 'text-ink' : 'text-muted'}`}>
                {n.level === 'warning' ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />}
                <span>
                  {n.level === 'warning' && <span className="sr-only">Warning: </span>}
                  {n.text}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">Statistics, odds information and model estimates are for information only. They are not betting advice and not a prediction.</p>
        </Card>
      </div>
    </>
  )
}

function TeamBlock({ name, short, crest, form }: { name: string; short?: string; crest?: string; form: FormEntry[] }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center">
      <Crest name={name} shortName={short} url={crest} size="lg" />
      <span className="break-words text-base font-bold sm:text-xl">{name}</span>
      <FormPills results={form.map((e) => e.result).reverse()} />
    </div>
  )
}

function StatRow({ label, help, a, b }: { label: string; help?: string; a: string; b: string }) {
  return (
    <tr>
      <th scope="row" className="py-2 text-left font-normal text-muted">
        {label}
        {help && <InfoTip text={help} />}
      </th>
      <td className="py-2 text-right">{a}</td>
      <td className="py-2 text-right">{b}</td>
    </tr>
  )
}

function FormList({ entries }: { entries: FormEntry[] }) {
  const { teamName, tz } = useApp()
  if (!entries.length) return <p className="text-sm text-muted">No completed matches before this fixture in the data.</p>
  return (
    <ul className="divide-y divide-line">
      {entries.map((e) => (
        <li key={e.match.id} className="flex items-center justify-between gap-3 py-2 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <span className="w-4 text-xs text-muted">
              <span aria-hidden>{e.venue}</span>
              <span className="sr-only">{e.venue === 'H' ? 'Home' : 'Away'} match against</span>
            </span>
            <span className="truncate">{teamName(e.opponentId)}</span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className="text-xs text-muted">{fmtKickoff(e.match.kickoff, tz, { dateOnly: true })}</span>
            <span className="tabular-nums">
              {e.scored}–{e.conceded}
            </span>
            <FormPills results={[e.result]} />
          </span>
        </li>
      ))}
    </ul>
  )
}

function VenueCard({ title, help, entries, summary, empty }: { title: string; help: string; entries: FormEntry[]; summary: TeamSummary; empty: string }) {
  return (
    <Card>
      <SectionTitle title={title} action={<InfoTip text={help} />} />
      {entries.length ? (
        <>
          <FormPills results={entries.map((e) => e.result).reverse()} />
          <p className="mt-3 text-sm text-muted">
            {summary.wins} won, {summary.draws} drawn, {summary.losses} lost. Scored {summary.goalsFor}, conceded {summary.goalsAgainst}.
          </p>
        </>
      ) : (
        <p className="text-sm text-muted">{empty}</p>
      )}
    </Card>
  )
}

function H2HBlock({ state, summary, hName, aName, tz, onRetry }: { state: H2HState; summary: ReturnType<typeof summariseHeadToHead> | null; hName: string; aName: string; tz: string; onRetry: () => void }) {
  if (state.status === 'loading') return <p role="status" className="text-sm text-muted">Loading head-to-head history…</p>
  if (state.status === 'unavailable') {
    if (state.reason === 'rate_limited' || state.reason === 'error') {
      return (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted">
            {state.reason === 'rate_limited' ? 'The data provider is busy right now, so head-to-head history could not be loaded.' : 'Head-to-head history could not be loaded just now.'}
          </p>
          <Button onClick={onRetry}>Try again</Button>
        </div>
      )
    }
    return <p className="text-sm text-muted">Head-to-head history isn't available from the data source for this match.</p>
  }
  if (state.meetings.length === 0 || !summary) return <p className="text-sm text-muted">No previous meetings between these teams are in the data we have.</p>
  const shown = state.meetings.slice(0, 10)
  const body: ReactNode = (
    <div className="relative overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">Previous meetings between {hName} and {aName}</caption>
        <thead>
          <tr className="text-left text-xs text-muted">
            <th scope="col" className="pb-2 font-medium">Date</th>
            <th scope="col" className="pb-2 font-medium">Competition</th>
            <th scope="col" className="pb-2 text-right font-medium">Home</th>
            <th scope="col" className="pb-2 text-center font-medium">Score</th>
            <th scope="col" className="pb-2 font-medium">Away</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {shown.map((m) => (
            <tr key={m.id}>
              <td className="py-2 pr-3 tabular-nums text-muted">{fmtKickoff(m.kickoff, tz, { dateOnly: true })} {new Date(m.kickoff).getFullYear()}</td>
              <td className="py-2 pr-3 text-muted">{m.competitionName}</td>
              <td className="py-2 pr-2 text-right">{m.homeTeamName}</td>
              <td className="py-2 px-2 text-center font-semibold tabular-nums">{m.score.home}–{m.score.away}</td>
              <td className="py-2">{m.awayTeamName}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
  return (
    <>
      <p className="mb-3 text-[15px]">
        Last {summary.meetings} meeting{summary.meetings === 1 ? '' : 's'}: <strong>{hName}</strong> won {summary.homeTeamWins}, <strong>{aName}</strong> won {summary.awayTeamWins}, {summary.draws} drawn. Goals: {hName} {summary.homeTeamGoals}, {aName} {summary.awayTeamGoals}.
      </p>
      {body}
    </>
  )
}

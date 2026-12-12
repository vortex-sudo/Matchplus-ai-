import type { Dataset, HeadToHeadMeeting, Match } from '@/domain/types'
import type { FormEntry, TeamSummary } from '@/engine/form'
import { timeAgo } from './util'

/** Past meetings of the same two teams that are present in the loaded data (finished, before this match). */
export function headToHeadFromDataset(match: Match, dataset: Dataset): HeadToHeadMeeting[] {
  const names = new Map(dataset.teams.map((t) => [t.id, t.name]))
  const comps = new Map(dataset.competitions.map((c) => [c.id, c.name]))
  const kickoff = Date.parse(match.kickoff)
  return dataset.matches
    .filter(
      (m) =>
        m.id !== match.id &&
        m.status === 'finished' &&
        m.score &&
        Date.parse(m.kickoff) < kickoff &&
        ((m.homeTeamId === match.homeTeamId && m.awayTeamId === match.awayTeamId) || (m.homeTeamId === match.awayTeamId && m.awayTeamId === match.homeTeamId)),
    )
    .sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff))
    .map((m) => ({
      id: m.id,
      kickoff: m.kickoff,
      competitionName: comps.get(m.competitionId) ?? 'Unknown competition',
      homeTeamId: m.homeTeamId,
      awayTeamId: m.awayTeamId,
      homeTeamName: names.get(m.homeTeamId) ?? 'Unknown team',
      awayTeamName: names.get(m.awayTeamId) ?? 'Unknown team',
      score: m.score!,
    }))
}

export interface H2HSummary {
  meetings: number
  /** wins for the team that is at home in the match being analysed, whichever ground the meeting was on */
  homeTeamWins: number
  awayTeamWins: number
  draws: number
  homeTeamGoals: number
  awayTeamGoals: number
}

/** Counted from the meetings themselves (never from a provider's pre-computed totals). */
export function summariseHeadToHead(meetings: HeadToHeadMeeting[], homeTeamId: string, awayTeamId: string): H2HSummary {
  const s: H2HSummary = { meetings: 0, homeTeamWins: 0, awayTeamWins: 0, draws: 0, homeTeamGoals: 0, awayTeamGoals: 0 }
  for (const m of meetings) {
    const homeIsOurHome = m.homeTeamId === homeTeamId && m.awayTeamId === awayTeamId
    const homeIsOurAway = m.homeTeamId === awayTeamId && m.awayTeamId === homeTeamId
    if (!homeIsOurHome && !homeIsOurAway) continue
    const ours = homeIsOurHome ? m.score.home : m.score.away
    const theirs = homeIsOurHome ? m.score.away : m.score.home
    s.meetings++
    s.homeTeamGoals += ours
    s.awayTeamGoals += theirs
    if (ours > theirs) s.homeTeamWins++
    else if (ours < theirs) s.awayTeamWins++
    else s.draws++
  }
  return s
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * "Alpha City won 4, drew 0 and lost 1 of their last 5 matches, scoring 10 goals and conceding 1."
 * With a venue: "... of their last 4 home matches ...".
 */
export function recordSentence(name: string, s: TeamSummary, venue?: 'home' | 'away'): string {
  if (s.played === 0) return `${name} has no completed ${venue ? `${venue} ` : ''}matches in the data we have.`
  const noun = s.played === 1 ? `${venue ? `${venue} ` : ''}match` : `${venue ? `${venue} ` : ''}matches`
  return `${name} won ${s.wins}, drew ${s.draws} and lost ${s.losses} of their last ${s.played} ${noun}, scoring ${plural(s.goalsFor, 'goal')} and conceding ${s.goalsAgainst}.`
}

/** Average expected goals over a team's finished matches, ONLY if enough real xG values exist; otherwise null. */
export function reliableXg(teamId: string, dataset: Dataset, minMatches = 3): number | null {
  const finished = new Set(dataset.matches.filter((m) => m.status === 'finished').map((m) => m.id))
  const vals = dataset.stats.filter((s) => s.teamId === teamId && s.xg !== undefined && finished.has(s.matchId)).map((s) => s.xg as number)
  if (vals.length < minMatches) return null
  return vals.reduce((a, b) => a + b, 0) / vals.length
}

export interface DataNote {
  level: 'info' | 'warning'
  text: string
}

export type H2HState =
  | { status: 'loading' }
  | { status: 'unavailable'; reason?: 'rate_limited' | 'not_available' | 'error' }
  | { status: 'ready'; meetings: HeadToHeadMeeting[] }

/** Where the data came from, how fresh it is, and everything that is missing or thin. */
export function dataNotes(args: {
  match: Match
  dataset: Dataset
  homeName: string
  awayName: string
  homeAll: FormEntry[]
  awayAll: FormEntry[]
  h2h: H2HState
  now?: Date
}): DataNote[] {
  const { match, dataset, homeName, awayName, homeAll, awayAll, h2h } = args
  const now = (args.now ?? new Date()).getTime()
  const notes: DataNote[] = []
  const source = dataset.mode === 'demo' ? 'simulated demo data' : match.source

  if (dataset.mode === 'demo') notes.push({ level: 'warning', text: 'This is simulated demo data. The teams and results are made up and say nothing about real football.' })
  notes.push({ level: 'info', text: `Match details last updated ${timeAgo(match.updatedAt, now)} (source: ${source}).` })
  if (now - Date.parse(dataset.fetchedAt) > 2 * 3_600_000) notes.push({ level: 'warning', text: `This page's data was loaded ${timeAgo(dataset.fetchedAt, now)}. Refresh to get the latest.` })

  if (match.status === 'postponed' || match.status === 'cancelled') notes.push({ level: 'warning', text: `This match is ${match.status}, so the kickoff time may no longer apply.` })
  if (match.status === 'finished' || match.status === 'live') notes.push({ level: 'info', text: 'The form and averages below use only matches played before this one kicked off.' })

  for (const [name, all] of [[homeName, homeAll], [awayName, awayAll]] as const) {
    if (all.length === 0) notes.push({ level: 'warning', text: `${name} has no completed matches in the data, so there is no form to show.` })
    else if (all.length < 5) notes.push({ level: 'warning', text: `${name} has only ${plural(all.length, 'completed match', 'completed matches')} in the data, so averages are based on a small sample.` })
  }
  const homeAtHome = homeAll.filter((e) => e.venue === 'H').length
  const awayAway = awayAll.filter((e) => e.venue === 'A').length
  if (homeAll.length > 0 && homeAtHome < 3) notes.push({ level: 'warning', text: `${homeName} has played only ${plural(homeAtHome, 'home match', 'home matches')} in the data, so their home form is thin.` })
  if (awayAll.length > 0 && awayAway < 3) notes.push({ level: 'warning', text: `${awayName} has played only ${plural(awayAway, 'away match', 'away matches')} in the data, so their away form is thin.` })

  if (dataset.stats.length === 0) notes.push({ level: 'warning', text: 'Shots, possession and expected goals (xG) are not provided by this data source, so they are not shown. Nothing has been estimated to fill the gap.' })

  if (h2h.status === 'unavailable')
    notes.push({
      level: 'warning',
      text:
        h2h.reason === 'rate_limited'
          ? 'Head-to-head history could not be loaded because the data provider is busy. Try again in a minute.'
          : 'Head-to-head history could not be loaded from the data source for this match.',
    })
  else if (h2h.status === 'ready' && h2h.meetings.length === 0) notes.push({ level: 'info', text: 'No previous meetings between these teams are in the data we have.' })

  return notes
}

/** Plain-English definitions shown next to the numbers. */
export const EXPLAIN = {
  goalsScored: 'The average number of goals the team scored per match in these matches.',
  goalsConceded: 'The average number of goals the team let in per match. Lower is better.',
  cleanSheets: 'Matches in which the team did not concede a goal.',
  form: 'Results of the last matches, newest on the right: W = win, D = draw, L = loss.',
  homeForm: 'Only matches this team played at home, because teams often perform differently at home and away.',
  awayForm: 'Only matches this team played away from home.',
  headToHead: 'How these two teams have done against each other in past meetings, from the home team\'s point of view.',
  xg: 'Expected goals (xG) measures the quality of the chances a team created. It is only shown when the data source provides it for enough matches.',
} as const

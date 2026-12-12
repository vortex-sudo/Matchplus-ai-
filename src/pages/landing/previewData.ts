import { buildDemoDataset } from '@/data/demo'
import { recentForm, summarise, type FormResult } from '@/engine/form'
import { dayKey } from '@/lib/util'
import { forecastMatch } from '@/engine/model'
import type { ForecastOutcome, Match, Team } from '@/domain/types'

export interface PreviewRow {
  match: Match
  home: Team
  away: Team
  homeForm: FormResult[]
  awayForm: FormResult[]
}

export interface PreviewData {
  competitionName: string
  rows: PreviewRow[]
  featured: {
    row: PreviewRow
    homeStats: ReturnType<typeof summarise>
    awayStats: ReturnType<typeof summarise>
    /** The real model run on the simulated data (labelled as such in the UI). */
    forecast: ForecastOutcome
  }
}

/**
 * The landing-page preview is made of the app's real components fed by the deterministic, clearly labelled
 * SIMULATED demo dataset (fictional teams). It makes no network request and says nothing about real football.
 */
export function buildPreview(now: Date = new Date()): PreviewData | null {
  const ds = buildDemoDataset(now)
  const teams = new Map(ds.teams.map((t) => [t.id, t]))
  const upcoming = ds.matches.filter((m) => m.status === 'scheduled')
  if (!upcoming.length) return null

  // First match day, in one competition, so the list looks like a real fixtures screen.
  const firstDay = dayKey(upcoming[0].kickoff, 'UTC')
  const compId = upcoming[0].competitionId
  const day = upcoming.filter((m) => m.competitionId === compId && dayKey(m.kickoff, 'UTC') === firstDay).slice(0, 4)

  const rows: PreviewRow[] = []
  for (const match of day) {
    const home = teams.get(match.homeTeamId)
    const away = teams.get(match.awayTeamId)
    if (!home || !away) continue
    rows.push({
      match,
      home,
      away,
      homeForm: recentForm(match.homeTeamId, ds, match.kickoff, 5).map((e) => e.result).reverse(),
      awayForm: recentForm(match.awayTeamId, ds, match.kickoff, 5).map((e) => e.result).reverse(),
    })
  }
  if (!rows.length) return null
  const first = rows[0]
  return {
    competitionName: ds.competitions.find((c) => c.id === compId)?.name ?? 'Demo competition',
    rows,
    featured: {
      row: first,
      homeStats: summarise(recentForm(first.match.homeTeamId, ds, first.match.kickoff, 5)),
      awayStats: summarise(recentForm(first.match.awayTeamId, ds, first.match.kickoff, 5)),
      forecast: forecastMatch(first.match, ds, { now }),
    },
  }
}

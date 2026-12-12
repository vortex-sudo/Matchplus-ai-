import type { Dataset, Match } from '@/domain/types'

export type FormResult = 'W' | 'D' | 'L'

export interface FormEntry {
  match: Match
  venue: 'H' | 'A'
  opponentId: string
  scored: number
  conceded: number
  result: FormResult
}

export interface TeamSummary {
  played: number
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
  cleanSheets: number
  perMatchFor: number | null
  perMatchAgainst: number | null
}

export function recentForm(teamId: string, dataset: Dataset, before: string | Date, limit = 5): FormEntry[] {
  const cutoff = typeof before === 'string' ? Date.parse(before) : before.getTime()
  return dataset.matches
    .filter((m) => m.status === 'finished' && m.score && Date.parse(m.kickoff) < cutoff && (m.homeTeamId === teamId || m.awayTeamId === teamId))
    .sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff))
    .slice(0, limit)
    .map((m) => {
      const home = m.homeTeamId === teamId
      const scored = home ? m.score!.home : m.score!.away
      const conceded = home ? m.score!.away : m.score!.home
      return {
        match: m,
        venue: home ? ('H' as const) : ('A' as const),
        opponentId: home ? m.awayTeamId : m.homeTeamId,
        scored,
        conceded,
        result: scored > conceded ? ('W' as const) : scored === conceded ? ('D' as const) : ('L' as const),
      }
    })
}

export function summarise(entries: FormEntry[]): TeamSummary {
  const played = entries.length
  const goalsFor = entries.reduce((s, e) => s + e.scored, 0)
  const goalsAgainst = entries.reduce((s, e) => s + e.conceded, 0)
  return {
    played,
    wins: entries.filter((e) => e.result === 'W').length,
    draws: entries.filter((e) => e.result === 'D').length,
    losses: entries.filter((e) => e.result === 'L').length,
    goalsFor,
    goalsAgainst,
    cleanSheets: entries.filter((e) => e.conceded === 0).length,
    perMatchFor: played ? goalsFor / played : null,
    perMatchAgainst: played ? goalsAgainst / played : null,
  }
}

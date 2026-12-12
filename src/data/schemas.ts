import { z } from 'zod'

/**
 * Validation of the payload returned by our server-side proxy (Supabase Edge Function).
 * The proxy normalises provider responses; we validate again on the client so a bad or
 * tampered payload is rejected rather than rendered.
 */
const iso = z.string().refine((s) => Number.isFinite(Date.parse(s)), 'invalid ISO date')

export const competitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  region: z.string(),
  season: z.string(),
})

export const teamSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  shortName: z.string().min(1),
  crestUrl: z.string().url().optional(),
})

export const matchSchema = z
  .object({
    id: z.string().min(1),
    competitionId: z.string().min(1),
    season: z.string(),
    homeTeamId: z.string().min(1),
    awayTeamId: z.string().min(1),
    kickoff: iso,
    status: z.enum(['scheduled', 'live', 'finished', 'postponed', 'cancelled']),
    score: z.object({ home: z.number().int().min(0), away: z.number().int().min(0) }).optional(),
    minute: z.number().int().min(0).max(130).optional(),
    source: z.enum(['demo', 'football-data.org']),
    updatedAt: iso,
  })
  .refine((m) => m.homeTeamId !== m.awayTeamId, 'home and away team must differ')

export const oddsSchema = z.object({
  matchId: z.string().min(1),
  market: z.literal('Match result (1X2)'),
  home: z.number().gt(1),
  draw: z.number().gt(1),
  away: z.number().gt(1),
  source: z.string().min(1),
  bookmaker: z.string().optional(),
  retrievedAt: iso,
  providerUpdatedAt: iso.optional(),
})

export const statsSchema = z.object({
  matchId: z.string(),
  teamId: z.string(),
  shots: z.number().min(0).optional(),
  shotsOnTarget: z.number().min(0).optional(),
  xg: z.number().min(0).optional(),
})

export const datasetSchema = z.object({
  mode: z.enum(['demo', 'live']),
  source: z.enum(['demo', 'football-data.org']),
  fetchedAt: iso,
  competitions: z.array(competitionSchema),
  teams: z.array(teamSchema),
  matches: z.array(matchSchema),
  stats: z.array(statsSchema).default([]),
  odds: z.array(oddsSchema).default([]),
  oddsStatus: z.enum(['available', 'not_in_plan', 'unavailable']).default('unavailable'),
})

export const liveOverlaySchema = z.object({
  fetchedAt: iso,
  matches: z.array(matchSchema),
})

export const meetingSchema = z.object({
  id: z.string().min(1),
  kickoff: iso,
  competitionName: z.string(),
  homeTeamId: z.string().min(1),
  awayTeamId: z.string().min(1),
  homeTeamName: z.string().min(1),
  awayTeamName: z.string().min(1),
  score: z.object({ home: z.number().int().min(0), away: z.number().int().min(0) }),
})

export const headToHeadSchema = z.object({
  fetchedAt: iso,
  meetings: z.array(meetingSchema),
})

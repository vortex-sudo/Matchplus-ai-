export type MatchStatus = 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'

export type DataSource = 'demo' | 'football-data.org'

export interface Competition {
  id: string
  name: string
  region: string
  season: string
}

export interface Team {
  id: string
  name: string
  shortName: string
  crestUrl?: string
}

export interface Score {
  home: number
  away: number
}

export interface Match {
  id: string
  competitionId: string
  season: string
  homeTeamId: string
  awayTeamId: string
  /** ISO-8601 UTC */
  kickoff: string
  status: MatchStatus
  /** Present only for finished (verified) or live matches. */
  score?: Score
  /** The provider's own match minute, only when it supplies one for an in-play match. */
  minute?: number
  source: DataSource
  updatedAt: string
}

/** Optional per-team match stats; each field may be missing depending on the provider plan. */
export interface TeamMatchStats {
  matchId: string
  teamId: string
  shots?: number
  shotsOnTarget?: number
  xg?: number
}

export interface Dataset {
  mode: 'demo' | 'live'
  source: DataSource
  fetchedAt: string
  /** When the last lightweight live refresh was merged in (live mode only). */
  liveUpdatedAt?: string
  competitions: Competition[]
  teams: Team[]
  matches: Match[]
  stats: TeamMatchStats[]
  /** Market odds actually supplied by the provider. Empty when the provider/plan supplies none; never invented. */
  odds: OddsSnapshot[]
  /** Why there may be no odds: 'available' (some supplied), 'not_in_plan' (provider says the plan lacks them), 'unavailable' (none supplied / demo). */
  oddsStatus: 'available' | 'not_in_plan' | 'unavailable'
}

/** Decimal odds for the match-result (1X2) market from one source at one time. */
export interface OddsSnapshot {
  matchId: string
  market: 'Match result (1X2)'
  /** Decimal odds (> 1). */
  home: number
  draw: number
  away: number
  /** Where the odds came from (provider name). */
  source: string
  /** Bookmaker name if the provider says which one; otherwise omitted. */
  bookmaker?: string
  /** When WE retrieved them. */
  retrievedAt: string
  /** The provider's own timestamp for the odds, if it supplies one. */
  providerUpdatedAt?: string
}

/** One past meeting between two teams (head-to-head history). */
export interface HeadToHeadMeeting {
  id: string
  /** ISO-8601 UTC */
  kickoff: string
  competitionName: string
  homeTeamId: string
  awayTeamId: string
  homeTeamName: string
  awayTeamName: string
  score: Score
}

// ---------- Model estimate types ----------

export interface OutcomeProbs {
  home: number
  draw: number
  away: number
}

export type DataQuality = 'insufficient' | 'low' | 'moderate' | 'good'

export interface ForecastWarning {
  code: 'SMALL_SAMPLE' | 'STALE_DATA' | 'NO_HOME_AWAY_SPLIT' | 'NO_XG' | 'NO_TEAM_NEWS' | 'DEMO_DATA'
  message: string
}

export interface ForecastInputSummary {
  homeMatches: number
  awayMatches: number
  leagueMatches: number
  leagueAvgHomeGoals: number
  leagueAvgAwayGoals: number
  latestResultAt: string | null
  /** ISO timestamp the cut-off was applied at (no match after this was used). */
  asOf: string
  /** When the data the estimate was built from was retrieved from the provider. */
  dataFetchedAt: string
}

/** An independent statistical estimate of the match result. A model estimate, never a prediction of certainty. */
export interface ForecastResult {
  available: true
  modelVersion: string
  createdAt: string
  matchId: string
  /** The model's expected goals for each side (model-derived; not provider xG). */
  expectedGoals: { home: number; away: number }
  outcome: OutcomeProbs
  strengths: {
    homeAttack: number
    homeDefence: number
    awayAttack: number
    awayDefence: number
    homeAdvantage: number
  }
  /** 0..1: how much history was available. Not the chance of being right. */
  dataCompleteness: number
  quality: DataQuality
  warnings: ForecastWarning[]
  inputs: ForecastInputSummary
}

export interface ForecastUnavailable {
  available: false
  matchId: string
  reason: string
  warnings: ForecastWarning[]
}

export type ForecastOutcome = ForecastResult | ForecastUnavailable

/** A forecast preserved at creation time. The pre-match probabilities are never changed afterwards. */
export interface SavedForecast {
  id: string
  matchId: string
  competitionId: string
  homeTeamName: string
  awayTeamName: string
  kickoff: string
  createdAt: string
  modelVersion: string
  outcome: OutcomeProbs
  expectedGoals: { home: number; away: number }
  dataCompleteness: number
  quality: DataQuality
  /** The cut-off of the data used (nothing after this time was used). */
  inputAsOf: string
  /** When the input data was retrieved from the provider (a reproducible reference for the inputs). */
  inputFetchedAt: string
  inputMatchCount: number
  mode: 'demo' | 'live'
  /**
   * 'saved' = created and stored before kickoff (a true track record).
   * 'backtest' = recomputed afterwards from pre-kickoff data only; never stored, never mixed with 'saved'.
   */
  kind: 'saved' | 'backtest'
  /** Filled once, when a verified final result exists. */
  evaluation?: ForecastEvaluation
}

export interface ForecastEvaluation {
  evaluatedAt: string
  finalScore: Score
  actual: 'home' | 'draw' | 'away'
  brier: number
  logLoss: number
  predictedClass: 'home' | 'draw' | 'away'
  correct: boolean
  evaluationVersion: string
}

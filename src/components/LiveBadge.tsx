import type { Match } from '@/domain/types'
import { matchClock, phaseLabel } from '@/engine/live'
import { useNow } from '@/lib/useNow'

/** "● LIVE ~63′". The minute is flagged "~" when estimated from kickoff time rather than supplied. */
export function LiveBadge({ match }: { match: Pick<Match, 'kickoff' | 'minute'> }) {
  const now = useNow()
  const clock = matchClock(match, now)
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-brand/40 bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">
      <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
      LIVE{clock ? ` · ${phaseLabel(clock)}` : ''}
    </span>
  )
}

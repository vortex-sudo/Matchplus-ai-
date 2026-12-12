import type { Competition, Dataset, Match, Team } from '@/domain/types'

/**
 * Deterministic SIMULATED data. Teams are fictional. Nothing here describes real football.
 * Match ids are stable (derived from absolute week numbers) so links to fixtures keep pointing
 * at the same fixtures from one day to the next.
 */

const WEEK = 7 * 86_400_000
const EPOCH = Date.UTC(2024, 0, 1) // a Monday

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function poissonSample(lambda: number, rnd: () => number): number {
  const L = Math.exp(-lambda)
  let k = 0
  let p = 1
  do {
    k++
    p *= rnd()
  } while (p > L && k < 12)
  return k - 1
}

const COMPETITIONS: Competition[] = [
  { id: 'demo-prem', name: 'Demo Premier Division', region: 'Simulated', season: 'Demo' },
  { id: 'demo-champ', name: 'Demo Championship', region: 'Simulated', season: 'Demo' },
]

interface DemoTeamDef {
  name: string
  comp: string
  attack: number
  defence: number
}

const TEAM_DEFS: DemoTeamDef[] = [
  { name: 'Alpha City', comp: 'demo-prem', attack: 1.35, defence: 0.8 },
  { name: 'Bravo United', comp: 'demo-prem', attack: 1.2, defence: 0.9 },
  { name: 'Charlie Town', comp: 'demo-prem', attack: 1.05, defence: 1.0 },
  { name: 'Delta Athletic', comp: 'demo-prem', attack: 1.0, defence: 0.95 },
  { name: 'Echo Rangers', comp: 'demo-prem', attack: 0.95, defence: 1.05 },
  { name: 'Foxtrot Wanderers', comp: 'demo-prem', attack: 0.85, defence: 1.1 },
  { name: 'Golf Albion', comp: 'demo-prem', attack: 0.8, defence: 1.2 },
  { name: 'Hotel Rovers', comp: 'demo-prem', attack: 0.75, defence: 1.3 },
  { name: 'India Orient', comp: 'demo-champ', attack: 1.25, defence: 0.85 },
  { name: 'Juliet Park', comp: 'demo-champ', attack: 1.1, defence: 0.95 },
  { name: 'Kilo Borough', comp: 'demo-champ', attack: 1.0, defence: 1.0 },
  { name: 'Lima County', comp: 'demo-champ', attack: 0.95, defence: 1.0 },
  { name: 'Mike Harriers', comp: 'demo-champ', attack: 0.9, defence: 1.1 },
  { name: 'November FC', comp: 'demo-champ', attack: 0.9, defence: 1.15 },
  { name: 'Oscar Dynamo', comp: 'demo-champ', attack: 0.8, defence: 1.2 },
  { name: 'Papa Sporting', comp: 'demo-champ', attack: 0.7, defence: 1.25 },
]

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-')

const TEAMS: Team[] = TEAM_DEFS.map((t) => ({
  id: `demo-${slug(t.name)}`,
  name: t.name,
  shortName: t.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 3)
    .toUpperCase(),
}))

/** Circle-method round robin: returns [homeIdx, awayIdx] pairs for a round (0..n-2). */
function roundPairs(n: number, round: number): [number, number][] {
  const idx = Array.from({ length: n }, (_, i) => i)
  const rest = idx.slice(1)
  const rot = round % (n - 1)
  const rotated = [...rest.slice(rest.length - rot), ...rest.slice(0, rest.length - rot)]
  const order = [0, ...rotated]
  const pairs: [number, number][] = []
  for (let i = 0; i < n / 2; i++) {
    const a = order[i]
    const b = order[n - 1 - i]
    pairs.push(i % 2 === 0 ? [a, b] : [b, a])
  }
  return pairs
}

export function buildDemoDataset(now: Date = new Date()): Dataset {
  const currentWeek = Math.floor((now.getTime() - EPOCH) / WEEK)
  const firstWeek = currentWeek - 22
  const lastWeek = currentWeek + 3
  const matches: Match[] = []

  for (const comp of COMPETITIONS) {
    const compTeams = TEAM_DEFS.map((t, i) => ({ ...t, i })).filter((t) => t.comp === comp.id)
    const n = compTeams.length
    for (let week = firstWeek; week <= lastWeek; week++) {
      const roundIdx = ((week % (2 * (n - 1))) + 2 * (n - 1)) % (2 * (n - 1))
      const reverse = roundIdx >= n - 1
      const pairs = roundPairs(n, roundIdx % (n - 1))
      pairs.forEach(([a, b], k) => {
        const homeDef = compTeams[reverse ? b : a]
        const awayDef = compTeams[reverse ? a : b]
        const kickoffMs = EPOCH + week * WEEK + (5 * 86_400_000 + (k % 2) * 3 * 3_600_000 + 14 * 3_600_000) // Saturday 14:00/17:00 UTC
        const id = `demo-w${week}-${comp.id}-${k}`
        const rnd = mulberry32(week * 1000 + k * 17 + comp.id.length)
        const finished = kickoffMs + 2 * 3_600_000 < now.getTime()
        const postponed = !finished && rnd() < 0.04
        let score: Match['score']
        if (finished) {
          const lh = 1.45 * homeDef.attack * awayDef.defence
          const la = 1.15 * awayDef.attack * homeDef.defence
          score = { home: poissonSample(lh, rnd), away: poissonSample(la, rnd) }
        }
        matches.push({
          id,
          competitionId: comp.id,
          season: 'Demo',
          homeTeamId: TEAMS[homeDef.i].id,
          awayTeamId: TEAMS[awayDef.i].id,
          kickoff: new Date(kickoffMs).toISOString(),
          status: finished ? 'finished' : postponed ? 'postponed' : 'scheduled',
          score,
          source: 'demo',
          updatedAt: now.toISOString(),
        })
      })
    }
  }

  return {
    mode: 'demo',
    source: 'demo',
    fetchedAt: now.toISOString(),
    competitions: COMPETITIONS,
    teams: TEAMS,
    matches: matches.sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff)),
    stats: [], // no xG/shots in demo: honest "not available"
    odds: [], // odds are never fabricated, even in demo mode
    oddsStatus: 'unavailable',
  }
}

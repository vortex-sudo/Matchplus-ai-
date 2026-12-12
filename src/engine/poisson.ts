/** Poisson probability mass: P(X = k) for rate lambda. Computed iteratively for numerical stability. */
export function poissonPmf(lambda: number, kMax: number): number[] {
  if (!(lambda >= 0) || !Number.isFinite(lambda)) throw new RangeError('lambda must be a finite number >= 0')
  const out = new Array<number>(kMax + 1)
  out[0] = Math.exp(-lambda)
  for (let k = 1; k <= kMax; k++) out[k] = (out[k - 1] * lambda) / k
  return out
}

export interface ScoreGrid {
  /** grid[h][a] = probability of the exact score h-a, renormalised to sum to 1. */
  grid: number[][]
  maxGoals: number
  /** Probability mass lost to the truncation before renormalisation. */
  truncatedMass: number
}

/** Independent-Poisson scoreline grid with optional Dixon-Coles low-score correction (rho). */
export function scoreGrid(lambdaHome: number, lambdaAway: number, maxGoals = 10, rho = 0): ScoreGrid {
  const ph = poissonPmf(lambdaHome, maxGoals)
  const pa = poissonPmf(lambdaAway, maxGoals)
  const grid: number[][] = []
  let total = 0
  for (let h = 0; h <= maxGoals; h++) {
    grid[h] = []
    for (let a = 0; a <= maxGoals; a++) {
      let p = ph[h] * pa[a]
      if (rho !== 0) {
        let tau = 1
        if (h === 0 && a === 0) tau = 1 - lambdaHome * lambdaAway * rho
        else if (h === 0 && a === 1) tau = 1 + lambdaHome * rho
        else if (h === 1 && a === 0) tau = 1 + lambdaAway * rho
        else if (h === 1 && a === 1) tau = 1 - rho
        p *= Math.max(tau, 0)
      }
      grid[h][a] = p
      total += p
    }
  }
  if (total <= 0) throw new Error('Degenerate score grid')
  for (let h = 0; h <= maxGoals; h++) for (let a = 0; a <= maxGoals; a++) grid[h][a] /= total
  return { grid, maxGoals, truncatedMass: Math.max(0, 1 - total) }
}

export function outcomeFromGrid(g: ScoreGrid): { home: number; draw: number; away: number } {
  let home = 0
  let draw = 0
  let away = 0
  for (let h = 0; h <= g.maxGoals; h++) {
    for (let a = 0; a <= g.maxGoals; a++) {
      const p = g.grid[h][a]
      if (h > a) home += p
      else if (h === a) draw += p
      else away += p
    }
  }
  return { home, draw, away }
}

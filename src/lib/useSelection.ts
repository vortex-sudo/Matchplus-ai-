import { useCallback } from 'react'
import { usePersistentState } from './usePersistentState'

/** The preset target counts offered as one-click buttons. */
export const TARGET_PRESETS = [5, 10, 20, 40] as const
export const MIN_TARGET = 1
/** The largest target the custom box accepts. */
export const MAX_TARGET = 100
export const DEFAULT_TARGET = 10

export type TargetCheck = { ok: true; value: number } | { ok: false; message: string }

/** Validate a user-entered target: a whole number from 1 to 100. */
export function validateTarget(raw: string | number): TargetCheck {
  const text = String(raw).trim()
  if (text === '') return { ok: false, message: `Enter a number from ${MIN_TARGET} to ${MAX_TARGET}.` }
  if (!/^\d+$/.test(text)) return { ok: false, message: 'Use a whole number, for example 25.' }
  const n = Number(text)
  if (n < MIN_TARGET) return { ok: false, message: `The target must be at least ${MIN_TARGET}.` }
  if (n > MAX_TARGET) return { ok: false, message: `The target can be at most ${MAX_TARGET}.` }
  return { ok: true, value: n }
}

export interface Counters {
  target: number
  selected: number
  eligible: number
  /** How many more fixtures are needed to reach the target (never negative). */
  remaining: number
  /** Target minus the fixtures that exist: how short the target is because there are not enough eligible fixtures. */
  shortfall: number
}

/** Counters shown beside the selection. They are derived, never stored, so they cannot drift out of date. */
export function counters(target: number, selected: number, eligible: number): Counters {
  return { target, selected, eligible, remaining: Math.max(0, target - selected), shortfall: Math.max(0, target - eligible) }
}

/**
 * Pick the first `target` ELIGIBLE fixtures. Never invents fixtures to reach the target:
 * if fewer are eligible, it selects what exists and reports the shortfall.
 */
export function fillToTarget(eligibleIds: string[], target: number): { selected: string[]; shortfall: number } {
  const unique = Array.from(new Set(eligibleIds))
  const selected = unique.slice(0, Math.min(target, MAX_TARGET))
  return { selected, shortfall: Math.max(0, target - unique.length) }
}

/** Plain-English sentence describing what happened when a target was applied. */
export function fillMessage(target: number, eligible: number, selected: number): string {
  if (eligible === 0) return `Target: ${target}. No fixtures match this date range and these filters, so nothing was selected.`
  if (eligible < target) {
    return `Target: ${target}. Only ${eligible} eligible fixture${eligible === 1 ? '' : 's'} match this date range and these filters, so ${selected === eligible ? `all ${eligible} ${eligible === 1 ? 'is' : 'are'}` : selected} selected. The other ${target - eligible} could not be found: widen the dates or clear the filters.`
  }
  return `Target: ${target}. Selected the first ${selected} of ${eligible} eligible fixtures.`
}

/** Fixtures the visitor selected for analysis, and their target. Kept in this browser so it survives opening a match. */
export function useSelection() {
  const [ids, setIds] = usePersistentState<string[]>('mp.compare', [])
  const [target, setTargetState] = usePersistentState<number>('mp.target', DEFAULT_TARGET)

  const setTarget = useCallback(
    (n: number) => {
      const t = Math.min(Math.max(Math.trunc(n), MIN_TARGET), MAX_TARGET)
      setTargetState(t)
      // lowering the target below the current selection trims the selection (oldest-first order is kept)
      setIds((p) => (p.length > t ? p.slice(0, t) : p))
    },
    [setIds, setTargetState],
  )
  /** Add one fixture; duplicates are ignored and the target is never exceeded. */
  const add = useCallback((id: string) => setIds((p) => (p.includes(id) || p.length >= target ? p : [...p, id])), [setIds, target])
  const remove = useCallback((id: string) => setIds((p) => p.filter((x) => x !== id)), [setIds])
  const toggle = useCallback((id: string) => setIds((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length >= target ? p : [...p, id])), [setIds, target])
  /** Replace the selection (duplicates dropped). `limit` lets a caller apply a new target in the same step. */
  const replace = useCallback((next: string[], limit: number = target) => setIds(Array.from(new Set(next)).slice(0, Math.min(limit, MAX_TARGET))), [setIds, target])
  const clear = useCallback(() => setIds([]), [setIds])

  return { ids, target, setTarget, add, remove, toggle, replace, clear, full: ids.length >= target }
}

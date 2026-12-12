import { describe, expect, it, beforeEach } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { counters, DEFAULT_TARGET, fillMessage, fillToTarget, MAX_TARGET, TARGET_PRESETS, useSelection, validateTarget } from './useSelection'

const ids = (n: number) => Array.from({ length: n }, (_, i) => `m${i}`)

describe('target validation', () => {
  it('offers the four presets', () => {
    expect([...TARGET_PRESETS]).toEqual([5, 10, 20, 40])
  })

  it.each([
    ['5', 5],
    ['40', 40],
    [' 12 ', 12],
    [7, 7],
    ['100', 100],
  ])('accepts %j', (raw, value) => {
    expect(validateTarget(raw)).toEqual({ ok: true, value })
  })

  it.each([
    ['', /enter a number from 1 to 100/i],
    ['abc', /whole number/i],
    ['2.5', /whole number/i],
    ['-3', /(whole number|at least)/i],
    ['0', /at least/i],
    [String(MAX_TARGET + 1), /at most/i],
    ['1e3', /whole number/i],
  ])('rejects %j with a message', (raw, msg) => {
    const r = validateTarget(raw)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toMatch(msg)
  })
})

describe('counters', () => {
  it('derives remaining and shortfall from real numbers', () => {
    expect(counters(10, 4, 30)).toEqual({ target: 10, selected: 4, eligible: 30, remaining: 6, shortfall: 0 })
    expect(counters(40, 23, 23)).toEqual({ target: 40, selected: 23, eligible: 23, remaining: 17, shortfall: 17 })
    expect(counters(5, 8, 8).remaining).toBe(0)
  })
})

describe('filling a target', () => {
  it('selects exactly the target when enough fixtures exist', () => {
    expect(fillToTarget(ids(45), 40)).toEqual({ selected: ids(45).slice(0, 40), shortfall: 0 })
  })

  it('40 requested but only 23 eligible: selects those 23, reports a shortfall of 17, invents nothing', () => {
    const r = fillToTarget(ids(23), 40)
    expect(r.selected).toEqual(ids(23))
    expect(r.shortfall).toBe(17)
  })

  it('never lists a fixture twice', () => {
    expect(fillToTarget(['a', 'b', 'a', 'c', 'b'], 5).selected).toEqual(['a', 'b', 'c'])
  })

  it('handles no eligible fixtures', () => {
    expect(fillToTarget([], 10)).toEqual({ selected: [], shortfall: 10 })
    expect(fillMessage(10, 0, 0)).toMatch(/nothing was selected/)
  })

  it('explains a shortfall in plain English', () => {
    expect(fillMessage(40, 23, 23)).toBe('Target: 40. Only 23 eligible fixtures match this date range and these filters, so all 23 are selected. The other 17 could not be found: widen the dates or clear the filters.')
    expect(fillMessage(10, 30, 10)).toBe('Target: 10. Selected the first 10 of 30 eligible fixtures.')
  })
})

describe('useSelection', () => {
  beforeEach(() => window.localStorage.clear())

  it('starts empty with the default target', () => {
    const { result } = renderHook(() => useSelection())
    expect(result.current.ids).toEqual([])
    expect(result.current.target).toBe(DEFAULT_TARGET)
  })

  it('prevents duplicates and never exceeds the target', () => {
    const { result } = renderHook(() => useSelection())
    act(() => result.current.setTarget(2))
    act(() => result.current.add('a'))
    act(() => result.current.add('a'))
    act(() => result.current.add('b'))
    act(() => result.current.add('c'))
    expect(result.current.ids).toEqual(['a', 'b'])
    expect(result.current.full).toBe(true)
  })

  it('toggle selects and deselects; remove and clear work', () => {
    const { result } = renderHook(() => useSelection())
    act(() => result.current.toggle('a'))
    act(() => result.current.toggle('b'))
    expect(result.current.ids).toEqual(['a', 'b'])
    act(() => result.current.toggle('a'))
    expect(result.current.ids).toEqual(['b'])
    act(() => result.current.remove('b'))
    expect(result.current.ids).toEqual([])
    act(() => result.current.replace(['x', 'y', 'x']))
    expect(result.current.ids).toEqual(['x', 'y'])
    act(() => result.current.clear())
    expect(result.current.ids).toEqual([])
  })

  it('lowering the target trims the selection; raising it keeps it', () => {
    const { result } = renderHook(() => useSelection())
    act(() => result.current.replace(ids(8)))
    act(() => result.current.setTarget(5))
    expect(result.current.ids).toEqual(ids(5))
    act(() => result.current.setTarget(40))
    expect(result.current.ids).toEqual(ids(5))
  })

  it('can apply a larger target and a full selection in one step', () => {
    const { result } = renderHook(() => useSelection())
    act(() => {
      result.current.setTarget(40)
      result.current.replace(ids(40), 40)
    })
    expect(result.current.ids).toHaveLength(40)
    expect(result.current.target).toBe(40)
  })

  it('keeps the selection and target in this browser, and restores them', () => {
    const first = renderHook(() => useSelection())
    act(() => {
      first.result.current.setTarget(20)
      first.result.current.replace(ids(3), 20)
    })
    first.unmount()
    const second = renderHook(() => useSelection())
    expect(second.result.current.ids).toEqual(ids(3))
    expect(second.result.current.target).toBe(20)
  })
})

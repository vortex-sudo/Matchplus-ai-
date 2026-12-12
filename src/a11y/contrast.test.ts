import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CHART } from '../lib/theme'

// Vitest does not process CSS, so read the file directly.
const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')

/** Parse the design tokens straight out of index.css so this test can never drift from the real colours. */
const tokens: Record<string, string> = {}
for (const m of css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})/g)) tokens[m[1]] = m[2].toLowerCase()

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const lin = (v: number) => {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
const lum = (hex: string) => {
  const [r, g, b] = rgb(hex)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
export const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
/** Colour `fg` at opacity `alpha` composited over `bg`. */
const over = (fg: string, bg: string, alpha: number) => {
  const f = rgb(fg)
  const b = rgb(bg)
  return '#' + f.map((v, i) => Math.round(v * alpha + b[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('')
}

const t = (name: string) => {
  if (!tokens[name]) throw new Error(`token --color-${name} not found in index.css`)
  return tokens[name]
}

describe('design tokens', () => {
  it('match the supplied brand direction (midnight navy surfaces, green + cyan accents)', () => {
    expect(t('bg')).toBe('#07111f')
    expect(t('surface')).toBe('#0b1728')
    expect(t('surface-2')).toBe('#101f33')
    expect(t('line')).toBe('#223249')
    expect(t('brand')).toBe('#24e58b')
    expect(t('cyan')).toBe('#00b8e8')
    expect(t('muted')).toBe('#94a3b8')
    expect(t('ink')).toBe('#ffffff')
  })

  it('chart colours in src/lib/theme.ts mirror the CSS tokens exactly', () => {
    expect(CHART.brand).toBe(t('brand'))
    expect(CHART.cyan).toBe(t('cyan'))
    expect(CHART.neutral).toBe(t('muted'))
    expect(CHART.grid).toBe(t('line'))
    expect(CHART.surface).toBe(t('surface'))
    expect(CHART.axis).toBe(t('muted'))
  })

  it('has no stray hard-coded colours in components (use tokens or the CHART palette)', () => {
    const files = import.meta.glob('/src/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const offenders: string[] = []
    for (const [path, src] of Object.entries(files)) {
      if (/\.test\./.test(path)) continue
      for (const m of src.matchAll(/#[0-9a-fA-F]{6}\b/g)) offenders.push(`${path}: ${m[0]}`)
    }
    expect(offenders).toEqual([])
  })
})

describe('colour contrast (WCAG 2.2 AA)', () => {
  const surfaces = ['bg', 'surface', 'surface-2'] as const

  it('reads the tokens', () => {
    expect(Object.keys(tokens).length).toBeGreaterThan(8)
  })

  it.each(surfaces)('body and muted text have at least 4.5:1 on %s', (s) => {
    expect(ratio(t('ink'), t(s))).toBeGreaterThanOrEqual(4.5)
    expect(ratio(t('muted'), t(s))).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['brand', 'cyan', 'warn', 'bad'])('accent text "%s" has at least 4.5:1 on every surface', (name) => {
    for (const s of surfaces) expect(ratio(t(name), t(s)), `${name} on ${s}`).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['brand', 'cyan', 'warn', 'bad'])('accent text "%s" stays readable on its own 10%% tint', (name) => {
    for (const s of surfaces) expect(ratio(t(name), over(t(name), t(s), 0.1)), `${name} tint on ${s}`).toBeGreaterThanOrEqual(4.5)
  })

  it('text on solid fills passes', () => {
    expect(ratio('#000000', t('brand'))).toBeGreaterThanOrEqual(4.5) // primary button, home segment
    expect(ratio('#000000', t('brand-dim'))).toBeGreaterThanOrEqual(4.5) // primary button hover
    expect(ratio('#000000', t('cyan'))).toBeGreaterThanOrEqual(4.5) // away segment
    expect(ratio('#ffffff', t('bad-solid'))).toBeGreaterThanOrEqual(4.5) // loss pill
    expect(ratio(t('ink'), t('surface-2'))).toBeGreaterThanOrEqual(4.5) // draw pill / draw segment
  })

  it('form-control borders and graphical marks have at least 3:1 (WCAG 1.4.11)', () => {
    for (const s of surfaces) {
      expect(ratio(t('control'), t(s)), `control border on ${s}`).toBeGreaterThanOrEqual(3)
      expect(ratio(CHART.neutral, t(s)), `draw ring segment on ${s}`).toBeGreaterThanOrEqual(3)
      expect(ratio(t('brand'), t(s))).toBeGreaterThanOrEqual(3)
      expect(ratio(t('cyan'), t(s))).toBeGreaterThanOrEqual(3)
    }
  })

  it('the keyboard focus ring (brand) is visible on every surface', () => {
    for (const s of surfaces) expect(ratio(t('brand'), t(s))).toBeGreaterThanOrEqual(3)
  })
})

/**
 * Chart colours. Recharts needs literal colour strings, so they are mirrored here from the design tokens in
 * src/index.css. A test (src/a11y/contrast.test.ts) fails if these drift from the CSS tokens.
 */
export const CHART = {
  brand: '#24e58b',
  cyan: '#00b8e8',
  /** neutral third segment (e.g. draw): at least 3:1 on every surface */
  neutral: '#94a3b8',
  grid: '#223249',
  surface: '#0b1728',
  axis: '#94a3b8',
} as const

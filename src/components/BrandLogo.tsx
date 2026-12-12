/**
 * The supplied MatchPulse AI logo, used as-is. Never redraw, recolour, crop or stretch it.
 *  - "dark"  : lockup for DARK backgrounds (green mark + white wordmark), transparent background
 *  - "light" : lockup for LIGHT backgrounds (green mark + navy wordmark), transparent background
 *  - "mark"  : the app-icon plate (mark only), for tight spaces
 * Height is set and width follows the file's own aspect ratio, so proportions are always preserved.
 */
const FILES = {
  dark: { src: '/brand/logo-dark.png', w: 609, h: 146 },
  light: { src: '/brand/logo-light.png', w: 637, h: 146 },
  mark: { src: '/brand/logo-mark.png', w: 217, h: 215 },
} as const

export type LogoVariant = keyof typeof FILES

export function BrandLogo({ variant = 'dark', height = 32, className = '', priority = false }: { variant?: LogoVariant; height?: number; className?: string; priority?: boolean }) {
  const f = FILES[variant]
  return (
    <img
      src={f.src}
      width={Math.round((height * f.w) / f.h)}
      height={height}
      alt="MatchPulse AI"
      decoding="async"
      loading={priority ? 'eager' : 'lazy'}
      draggable={false}
      style={{ height, width: 'auto' }}
      className={`block select-none ${className}`}
    />
  )
}

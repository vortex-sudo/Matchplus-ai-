import { useEffect, useId, useState, type ReactNode } from 'react'
import { AlertTriangle, Inbox, Loader2, RefreshCw } from 'lucide-react'
import type { FormResult } from '@/engine/form'
import type { DataQuality, MatchStatus, OutcomeProbs } from '@/domain/types'
import { pct } from '@/lib/util'
import { useConsent } from '@/state/Consent'

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-surface p-4 sm:p-5 ${className}`}>{children}</section>
}

export function SectionTitle({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      </div>
      {action}
    </div>
  )
}

type Tone = 'neutral' | 'brand' | 'cyan' | 'warn' | 'bad'

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  const tones: Record<Tone, string> = {
    neutral: 'border-line bg-surface-2 text-muted',
    brand: 'border-brand/30 bg-brand/10 text-brand',
    cyan: 'border-cyan/30 bg-cyan/10 text-cyan',
    warn: 'border-warn/30 bg-warn/10 text-warn',
    bad: 'border-bad/30 bg-bad/10 text-bad',
  }
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>{children}</span>
}

export function StatusBadge({ status }: { status: MatchStatus }) {
  const map: Record<MatchStatus, { label: string; tone: Tone }> = {
    scheduled: { label: 'Scheduled', tone: 'cyan' },
    live: { label: 'Live', tone: 'brand' },
    finished: { label: 'Full time', tone: 'neutral' },
    postponed: { label: 'Postponed', tone: 'warn' },
    cancelled: { label: 'Cancelled', tone: 'bad' },
  }
  const s = map[status]
  return <Badge tone={s.tone}>{s.label}</Badge>
}

/** How much history the model had for a fixture. This is about data, not about being right. */
export function QualityBadge({ quality }: { quality: DataQuality }) {
  const tone: Tone = quality === 'good' ? 'brand' : quality === 'moderate' ? 'warn' : 'bad'
  const label = quality === 'good' ? 'Good data' : quality === 'moderate' ? 'Some data' : 'Limited data'
  return (
    <Badge tone={tone}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-current" /> {label}
    </Badge>
  )
}

/** Home / draw / away as one bar, always with the numbers as text too. */
export function ProbBar({ probs, homeLabel, awayLabel, animate = false }: { probs: OutcomeProbs; homeLabel: string; awayLabel: string; animate?: boolean }) {
  const seg = [
    { k: 'home', label: homeLabel, p: probs.home, cls: 'bg-brand text-black' },
    { k: 'draw', label: 'Draw', p: probs.draw, cls: 'bg-surface-2 text-ink' },
    { k: 'away', label: awayLabel, p: probs.away, cls: 'bg-cyan text-black' },
  ]
  return (
    <div>
      <div className="flex h-8 overflow-hidden rounded-lg border border-line" role="img" aria-label={`${homeLabel} ${pct(probs.home)}, draw ${pct(probs.draw)}, ${awayLabel} ${pct(probs.away)}`}>
        {seg.map((s, i) => (
          <div
            key={s.k}
            style={{ width: `${s.p * 100}%`, ...(animate ? ({ '--d': `${1700 + i * 150}ms` } as React.CSSProperties) : {}) }}
            className={`grid place-items-center text-xs font-semibold ${animate ? 'mp-grow-x' : ''} ${s.cls}`}
          >
            {s.p >= 0.1 ? pct(s.p) : ''}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-2 text-xs text-muted">
        {seg.map((s) => (
          <span key={s.k} className="truncate">
            {s.label} {pct(s.p)}
          </span>
        ))}
      </div>
    </div>
  )
}

function hue(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360
  return h
}

const CREST_SIZE = { sm: 'h-8 w-8 text-xs', md: 'h-9 w-9 text-xs', lg: 'h-16 w-16 text-lg' }

/** Crest images may only come from the provider's own image host. */
const CREST_HOST = 'crests.football-data.org'
export function isAllowedCrestUrl(url: string | undefined): url is string {
  if (!url) return false
  try {
    const u = new URL(url)
    return u.protocol === 'https:' && u.hostname === CREST_HOST
  } catch {
    return false
  }
}

/**
 * Team crest. Loading a crest sends the visitor's IP address to a third party (football-data.org's image host),
 * so it only happens if the visitor opted in (see ConsentBanner). Otherwise, initials on a tint derived from the
 * team name are shown. Decorative only: the team name is always present as text next to it.
 */
export function Crest({ name, shortName, url, size = 'md' }: { name: string; shortName?: string; url?: string; size?: keyof typeof CREST_SIZE }) {
  const { externalImages } = useConsent()
  const initials = shortName ?? name.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase()
  if (externalImages && isAllowedCrestUrl(url)) {
    return (
      <img
        src={url}
        alt=""
        referrerPolicy="no-referrer"
        className={`${CREST_SIZE[size].split(' ').slice(0, 2).join(' ')} shrink-0 object-contain`}
        loading="lazy"
      />
    )
  }
  const h = hue(name)
  return (
    <span
      aria-hidden
      style={{ background: `hsl(${h} 45% 22%)`, borderColor: `hsl(${h} 50% 38%)`, color: `hsl(${h} 80% 82%)` }}
      className={`grid shrink-0 place-items-center rounded-full border font-bold ${CREST_SIZE[size]}`}
    >
      {initials}
    </span>
  )
}

/**
 * Compact form markers (most recent on the right). Result is encoded by SHAPE as well as colour
 * (win = filled circle, draw = hollow ring, loss = filled diamond) so it never relies on colour alone.
 */
export function FormDots({ results }: { results: FormResult[] }) {
  if (!results.length) return <span className="text-xs text-muted">No form</span>
  const words = { W: 'win', D: 'draw', L: 'loss' }
  const cls = {
    W: 'h-2.5 w-2.5 rounded-full bg-brand',
    D: 'h-2.5 w-2.5 rounded-full border-2 border-muted',
    L: 'h-2 w-2 rotate-45 rounded-[1px] bg-bad',
  }
  return (
    <span className="inline-flex items-center gap-1.5" role="img" aria-label={`Recent form, oldest first: ${results.map((r) => words[r]).join(', ')}`}>
      {results.map((r, i) => (
        <span key={i} aria-hidden className={cls[r]} />
      ))}
    </span>
  )
}

export function FormPills({ results }: { results: FormResult[] }) {
  if (!results.length) return <span className="text-xs text-muted">No recent results</span>
  const cls = { W: 'bg-brand text-black', D: 'bg-surface-2 text-ink border border-control', L: 'bg-bad-solid text-white' }
  const words = { W: 'win', D: 'draw', L: 'loss' }
  return (
    <span className="inline-flex flex-wrap justify-center gap-1" role="img" aria-label={`Recent form, oldest first: ${results.map((r) => words[r]).join(', ')}`}>
      {results.map((r, i) => (
        <span key={i} aria-hidden className={`grid h-5 w-5 place-items-center rounded-full text-xs font-bold sm:h-6 sm:w-6 ${cls[r]}`}>
          {r}
        </span>
      ))}
    </span>
  )
}

/** Small "?" that explains jargon in plain words. Works on hover, focus and tap. */
export function InfoTip({ text, label = 'What does this mean?' }: { text: string; label?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <span className="relative inline-flex align-middle">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
        className="ml-1 grid h-6 w-6 place-items-center rounded-full border border-control text-xs font-bold text-muted hover:border-brand hover:text-brand"
      >
        ?
      </button>
      {open && (
        <span id={id} role="tooltip" className="absolute left-1/2 top-7 z-30 w-60 -translate-x-1/2 rounded-lg border border-control bg-surface-2 p-3 text-xs font-normal leading-relaxed text-ink shadow-xl">
          {text}
        </span>
      )}
    </span>
  )
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-muted">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}
    </div>
  )
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-10 text-center">
      <Inbox className="h-8 w-8 text-muted" aria-hidden />
      <p className="font-medium">{title}</p>
      {body && <p className="max-w-md text-sm text-muted">{body}</p>}
      {action}
    </div>
  )
}

export function ErrorState({ title, body, onRetry, children }: { title: string; body: string; onRetry?: () => void; children?: ReactNode }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border border-bad/40 bg-bad/5 px-6 py-10 text-center">
      <AlertTriangle className="h-8 w-8 text-bad" aria-hidden />
      <p className="font-medium">{title}</p>
      <p className="max-w-lg text-sm text-muted">{body}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {onRetry && (
          <Button onClick={onRetry}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Retry
          </Button>
        )}
        {children}
      </div>
    </div>
  )
}

export function Button({
  children,
  onClick,
  variant = 'secondary',
  disabled,
  type = 'button',
  className = '',
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
}) {
  const v = {
    primary: 'bg-brand text-black hover:bg-brand-dim font-semibold',
    secondary: 'border border-control bg-surface-2 hover:border-ink',
    ghost: 'text-muted hover:text-ink',
    danger: 'border border-bad/60 text-bad hover:bg-bad/10',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${v} ${className}`}
    >
      {children}
    </button>
  )
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs">
      <span className="text-muted">{label}</span>
      {children}
    </label>
  )
}

export const inputCls = 'rounded-lg border border-control bg-surface-2 px-3 py-2 text-sm text-ink placeholder:text-muted'

/** Keeps the browser tab / screen-reader page title in step with the visible page. */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    document.title = `${title} · MatchPulse AI`
  }, [title])
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  useDocumentTitle(title)
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </header>
  )
}

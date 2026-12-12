import { useEffect, useRef } from 'react'
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom'
import { CalendarDays, Radio, RefreshCw } from 'lucide-react'
import { ConsentBanner } from './ConsentBanner'
import { Footer } from './Footer'
import { BrandLogo } from './BrandLogo'
import { useApp } from '@/state/AppState'
import { timeAgo } from '@/lib/util'

/** The whole product: fixtures (with match analysis behind them) and live scores. */
const NAV = [
  { to: '/fixtures', label: 'Fixtures', icon: CalendarDays },
  { to: '/live', label: 'Live Scores', icon: Radio },
]

/** The supplied logo, linking back to the public home page. */
function Logo({ height = 34 }: { height?: number }) {
  return (
    <Link to="/" aria-label="MatchPulse AI, home page" className="inline-block rounded-md">
      <BrandLogo variant="dark" height={height} priority />
    </Link>
  )
}

/** After in-app navigation, move keyboard/screen-reader focus to the new page (not on first load). */
function useFocusMainOnNavigation() {
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    document.getElementById('main')?.focus({ preventScroll: false })
  }, [pathname])
}

export function Layout() {
  const { pathname } = useLocation()
  useFocusMainOnNavigation()
  const { dataset, refresh, status } = useApp()
  const liveCount = dataset?.matches.filter((m) => m.status === 'live').length ?? 0

  const link = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors ${
      isActive ? 'border-brand/30 bg-brand/10 text-brand' : 'border-transparent text-muted hover:bg-surface-2 hover:text-ink'
    }`
  const mobileLink = ({ isActive }: { isActive: boolean }) => `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs font-medium ${isActive ? 'text-brand' : 'text-muted'}`

  return (
    <div className="min-h-full md:grid md:grid-cols-[236px_1fr]">
      <a
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:font-semibold focus:text-black"
      >
        Skip to main content
      </a>
      <ConsentBanner />
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen flex-col gap-6 border-r border-line bg-surface p-4 md:flex">
        <div className="px-1 pt-1">
          <Logo />
        </div>
        <nav aria-label="Primary" className="flex flex-col gap-1">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={link}>
              <n.icon className="h-4 w-4" aria-hidden /> {n.label}
              {n.to === '/live' && liveCount > 0 && (
                <span className="ml-auto rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-black">
                  {liveCount}
                  <span className="sr-only"> matches live now</span>
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto flex flex-col gap-3">
          <p className="px-1 text-xs leading-relaxed text-muted">Football statistics for information only, not betting advice.</p>
          {dataset && (
            <div className="flex items-center justify-between gap-2 px-1 text-xs text-muted">
              <span>Data updated {timeAgo(dataset.fetchedAt)}</span>
              <button onClick={refresh} aria-label="Refresh data" className="rounded p-2 hover:text-ink" disabled={status === 'loading'}>
                <RefreshCw className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin' : ''}`} aria-hidden />
              </button>
            </div>
          )}
        </div>
      </aside>

      <div className="flex min-h-full flex-col pb-16 md:pb-0">
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
          <Logo height={28} />
          {dataset && (
            <button onClick={refresh} aria-label="Refresh data" className="grid h-9 w-9 place-items-center rounded-full border border-control text-muted hover:text-ink" disabled={status === 'loading'}>
              <RefreshCw className={`h-4 w-4 ${status === 'loading' ? 'animate-spin' : ''}`} aria-hidden />
            </button>
          )}
        </header>
        <DataModeBanner />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 outline-none sm:px-6">
          <div key={pathname} className="mp-page">
            <Outlet />
          </div>
        </main>
        <Footer />
      </div>

      <nav aria-label="Primary mobile" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface md:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} className={mobileLink}>
            <n.icon className="h-5 w-5" aria-hidden />
            {n.label}
            {n.to === '/live' && liveCount > 0 && <span className="sr-only"> ({liveCount} live now)</span>}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function DataModeBanner() {
  const { dataset, liveConfigured, forcedDemo, setForcedDemo } = useApp()
  if (!dataset || dataset.mode !== 'demo') return null
  return (
    <div role="note" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warn/30 bg-warn/10 px-4 py-2 text-sm text-warn">
      <strong>DEMO MODE</strong>
      <span className="text-warn/90">
        Practice data: the teams and results are made up and don't describe real football.
        {!liveConfigured && ' Real data needs a free API key (see README).'}
      </span>
      {liveConfigured && forcedDemo && (
        <button className="underline" onClick={() => setForcedDemo(false)}>
          Switch to live data
        </button>
      )}
    </div>
  )
}

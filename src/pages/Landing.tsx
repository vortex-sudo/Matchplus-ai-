import { useEffect, useMemo, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Check, LineChart, Percent, Radio } from 'lucide-react'
import { BrandLogo } from '@/components/BrandLogo'
import { ConsentBanner } from '@/components/ConsentBanner'
import { Footer } from '@/components/Footer'
import { buildPreview } from './landing/previewData'
import { AppPreview } from './landing/Previews'

const HEADLINE = ['Understand', 'Every', 'Match.']

const CAPABILITIES = [
  {
    icon: CalendarDays,
    title: 'Fixtures and selection',
    body: "Browse any day's matches, filter by competition or team, and select 5, 10, 20, 40 or your own number of fixtures to analyse together.",
  },
  {
    icon: LineChart,
    title: 'Match analysis',
    body: 'Recent results, home and away form, goals scored and conceded and head-to-head history, with a note on any data that is missing.',
  },
  {
    icon: Percent,
    title: 'Odds and estimates',
    body: 'Where your data plan supplies market odds, see the probabilities they imply beside an independent model estimate, and how well that model has performed.',
  },
  {
    icon: Radio,
    title: 'Live scores',
    body: "Follow matches in play with the score and match time from a genuine data provider. Optional, and honest when live data isn't available.",
  },
]

const STEPS = [
  { n: '1', title: 'Choose fixtures', body: 'Pick a day or the next 7 or 30 days, then select how many fixtures to review.' },
  { n: '2', title: 'We gather the evidence', body: "Each team's past results, head-to-head history and any market odds the provider supplies." },
  { n: '3', title: 'Compare the numbers', body: 'Odds become implied probabilities, set beside a model estimate, with the data limits and uncertainty shown for every fixture.' },
]

const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-7 py-3.5 text-base font-semibold text-black transition-colors hover:bg-brand-dim'

export function Landing() {
  const preview = useMemo(() => buildPreview(), [])

  useEffect(() => {
    document.title = 'MatchPulse AI · Understand every match'
  }, [])

  return (
    <div className="relative min-h-full overflow-x-clip bg-bg">
      <a
        href="#top"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-brand focus:px-4 focus:py-2 focus:font-semibold focus:text-black"
      >
        Skip to main content
      </a>
      <ConsentBanner />

      {/* Decorative background: slow-drifting colour fields and a faint pitch grid. Not announced, no pointer events. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[44rem] overflow-hidden">
        <div className="mp-grid absolute inset-0" />
        <div className="mp-orb-a absolute -left-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-brand/15 blur-3xl" />
        <div className="mp-orb-b absolute -right-24 top-24 h-[30rem] w-[30rem] rounded-full bg-cyan/15 blur-3xl" />
      </div>

      <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <a href="#top" aria-label="MatchPulse AI, top of page" className="mp-logo-in rounded-md">
            <BrandLogo variant="dark" height={34} priority />
          </a>
          <nav aria-label="Main" className="flex items-center gap-2">
            <Link to="/live" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-muted hover:text-ink sm:inline-block">
              Live Scores
            </Link>
            <Link to="/fixtures" className="inline-flex rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-black hover:bg-brand-dim">
              Explore Fixtures
            </Link>
          </nav>
        </div>
      </header>

      <main id="top" tabIndex={-1} className="relative z-10 outline-none">
        <section aria-labelledby="hero-title" className="mx-auto max-w-6xl px-4 pb-14 pt-14 text-center sm:px-6 sm:pt-20">
          <h1 id="hero-title" className="mx-auto max-w-4xl text-5xl font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
            {HEADLINE.map((w, i) => (
              <span key={w}>
                <span className={`mp-in inline-block ${i === 2 ? 'text-brand' : ''}`} style={{ '--d': `${250 + i * 120}ms` } as CSSProperties}>
                  {w}
                </span>{' '}
              </span>
            ))}
          </h1>

          <p className="mp-in mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-muted" style={{ '--d': '700ms' } as CSSProperties}>
            MatchPulse AI turns football fixtures into clear match analysis: recent form, goals and head-to-head, market odds where available, and an independent statistical estimate to compare them with, all explained in plain English.
          </p>

          <div className="mp-in mt-9" style={{ '--d': '850ms' } as CSSProperties}>
            <Link to="/fixtures" className={btnPrimary}>
              Explore Fixtures <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </div>

          <ul className="mp-in mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted" style={{ '--d': '950ms' } as CSSProperties}>
            {['Free to use', 'No account or cookies', 'Statistics, not betting tips', 'For ages 18+'].map((t) => (
              <li key={t} className="inline-flex items-center gap-1.5">
                <Check className="h-4 w-4 text-brand" aria-hidden /> {t}
              </li>
            ))}
          </ul>

          {preview && (
            <div className="mt-14 text-left">
              <AppPreview data={preview} />
            </div>
          )}
        </section>

        <section aria-labelledby="capabilities-title" className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <h2 id="capabilities-title" className="text-2xl font-bold tracking-tight">
            What it does
          </h2>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CAPABILITIES.map((c) => (
              <li key={c.title}>
                <article className="mp-lift h-full rounded-2xl border border-line bg-surface p-5">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand">
                    <c.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="mt-4 text-base font-semibold">{c.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{c.body}</p>
                </article>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="process-title" className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
          <h2 id="process-title" className="text-2xl font-bold tracking-tight">
            How the analysis works
          </h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-3">
            {STEPS.map((s) => (
              <li key={s.n} className="mp-lift flex gap-4 rounded-2xl border border-line bg-surface p-5">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-black">
                  {s.n}
                </span>
                <span>
                  <h3 className="text-base font-semibold">
                    <span className="sr-only">Step {s.n}: </span>
                    {s.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{s.body}</p>
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-muted">Statistics and estimates are for information only. They are not predictions, not tips and not betting advice.</p>
        </section>
      </main>

      <div className="relative z-10">
        <Footer />
      </div>
    </div>
  )
}

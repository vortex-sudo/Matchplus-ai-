import { Link } from 'react-router-dom'
import { useConsent } from '@/state/Consent'
import { Button } from './ui'

/**
 * Privacy choices. Designed to avoid dark patterns:
 *  - "Allow" and "Don't allow" are the same size, style and position weight; neither is highlighted.
 *  - Nothing optional is enabled before a choice; closing without choosing is not possible to mis-read as consent.
 *  - It explains exactly what the option does, in plain words, and links to the full policies.
 *  - It can be reopened at any time from the footer ("Privacy choices"), and withdrawing is as easy as giving.
 * We set no cookies and use no analytics, advertising or tracking.
 */
export function ConsentBanner() {
  const { bannerOpen, decided, externalImages, acceptOptional, rejectOptional, closeChoices } = useConsent()
  if (!bannerOpen) return null
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-labelledby="consent-title"
      aria-describedby="consent-desc"
      className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-xl rounded-2xl border border-control bg-surface-2 p-4 shadow-2xl md:bottom-4"
    >
      <h2 id="consent-title" className="text-base font-semibold">
        Your privacy choices
      </h2>
      <div id="consent-desc" className="mt-2 space-y-2 text-sm text-muted">
        <p>
          MatchPulse AI sets <strong className="text-ink">no cookies</strong> and has <strong className="text-ink">no analytics, advertising or tracking</strong>. It remembers your filters, selected fixtures and saved estimates only in this
          browser, because you asked it to.
        </p>
        <p>
          <strong className="text-ink">Optional:</strong> show real team crests. They load directly from football-data.org's image server, which then sees your IP address and browser type. If you say no, the app shows
          team initials instead and works exactly the same.
        </p>
        <p>
          This service is for people aged 18 or over. Read the <Link to="/legal/privacy" className="text-brand underline">Privacy Policy</Link> and{' '}
          <Link to="/legal/cookies" className="text-brand underline">Cookie Policy</Link>.
        </p>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="secondary" className="min-w-[10rem] flex-1" onClick={acceptOptional}>
          Show team crests
        </Button>
        <Button variant="secondary" className="min-w-[10rem] flex-1" onClick={rejectOptional}>
          Don't show crests
        </Button>
      </div>
      {decided && (
        <p className="mt-3 text-xs text-muted">
          Currently: team crests are <strong className="text-ink">{externalImages ? 'on' : 'off'}</strong>.{' '}
          <button className="underline" onClick={closeChoices}>
            Close without changing
          </button>
        </p>
      )}
    </section>
  )
}

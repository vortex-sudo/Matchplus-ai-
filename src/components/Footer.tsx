import { Link } from 'react-router-dom'
import { useConsent } from '@/state/Consent'

const LINKS = [
  { to: '/legal/privacy', label: 'Privacy Policy' },
  { to: '/legal/terms', label: 'Terms of Service' },
  { to: '/legal/refunds', label: 'Refund Policy' },
  { to: '/legal/cookies', label: 'Cookie Policy' },
  { to: '/legal/third-parties', label: 'Third-party services & licences' },
  { to: '/legal/accessibility', label: 'Accessibility' },
  { to: '/legal/contact', label: 'Contact & business details' },
]

export function Footer() {
  const { openChoices } = useConsent()
  return (
    <footer className="mx-auto mt-10 w-full max-w-6xl border-t border-line px-4 py-6 text-sm text-muted sm:px-6">
      <nav aria-label="Legal and information">
        <ul className="flex flex-wrap gap-x-5 gap-y-2">
          {LINKS.map((l) => (
            <li key={l.to}>
              <Link to={l.to} className="underline-offset-2 hover:text-ink hover:underline">
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <button type="button" onClick={openChoices} className="underline-offset-2 hover:text-ink hover:underline">
              Privacy choices
            </button>
          </li>
        </ul>
      </nav>
      <p className="mt-4 max-w-3xl leading-relaxed">
        MatchPulse AI shows football fixtures and statistics for information only. It is not betting advice. For ages 18 and over. Free to use, with no payments or accounts. Football data from{' '}
        <a href="https://www.football-data.org" rel="noreferrer noopener" target="_blank" className="underline hover:text-ink">
          football-data.org
        </a>
        .
      </p>
    </footer>
  )
}

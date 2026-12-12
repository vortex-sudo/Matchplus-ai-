import { Link } from 'react-router-dom'
import { STORAGE_ENTRIES } from '@/legal/storageKeys'
import { Button } from '@/components/ui'
import { useConsent } from '@/state/Consent'
import { DataTable, LegalLayout, Section } from './LegalLayout'

export function CookiePolicy() {
  const { externalImages, decided, decidedAt, openChoices } = useConsent()
  return (
    <LegalLayout title="Cookie Policy" intro="MatchPulse AI sets no cookies. It does keep a few items in your browser's local storage, listed in full below, and has one optional feature that contacts a third party.">
      <Section title="1. Cookies">
        <p>
          We do not set or read cookies, and we do not use cookie-based or other tracking technologies, analytics, advertising or social-media plug-ins. Our hosting platform may set a strictly necessary technical cookie for team
          members who are signed in and previewing a protected build; visitors to the public site are not sent cookies by us.
        </p>
      </Section>

      <Section title="2. Local storage (everything we keep in your browser)">
        <p>
          Local storage lets the site remember things on <em>your</em> device. It is never sent to us. It is used only because you asked for the feature, and stays until you delete it.
        </p>
        <DataTable
          head={['Item (keys)', 'What it holds', 'Purpose', 'Type']}
          rows={STORAGE_ENTRIES.map((e) => [<code key="k">{e.keys.join(', ')}</code>, e.what, e.purpose, e.category])}
        />
      </Section>

      <Section title="3. Your choice about team crests">
        <p>
          Team crest images are loaded directly by your browser from football-data.org's image server. That server can then see your IP address and browser type. We therefore load them <strong>only if you say yes</strong>. If you
          say no, team initials are shown instead and nothing else changes.
        </p>
        <p className="mt-3">
          {decided ? (
            <>
              Your current choice: crests are <strong>{externalImages ? 'on' : 'off'}</strong>
              {decidedAt ? ` (chosen ${new Date(decidedAt).toLocaleDateString('en-GB')})` : ''}.
            </>
          ) : (
            <>You have not chosen yet, so crests are off.</>
          )}
        </p>
        <Button className="mt-3" onClick={openChoices}>
          Change my choice
        </Button>
        <p className="mt-2 text-sm text-muted">You can also use the "Privacy choices" link in the footer of every page.</p>
      </Section>

      <Section title="4. Deleting what is stored">
        <p>
          Use "Delete my data" on the <Link to="/legal/privacy">Privacy Policy</Link> page, or clear this site's data in your browser settings. Doing so also removes your privacy choice, so you will be asked again.
        </p>
      </Section>
    </LegalLayout>
  )
}

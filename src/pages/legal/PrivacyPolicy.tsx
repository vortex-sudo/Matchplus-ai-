import { Link } from 'react-router-dom'
import { BUSINESS } from '@/config/business'
import { DataControls } from '@/components/DataControls'
import { useConsent } from '@/state/Consent'
import { Button } from '@/components/ui'
import { DataTable, EmailLink, LegalLayout, OperatorBlock, Section } from './LegalLayout'

export function PrivacyPolicy() {
  const { openChoices } = useConsent()
  return (
    <LegalLayout
      title="Privacy Policy"
      intro="MatchPulse AI is built to work without an account and without collecting personal data. This page explains exactly what is and isn't processed, why, and how to control it."
    >
      <Section title="1. Who is responsible">
        <p>The controller of any personal data described here is:</p>
        <OperatorBlock />
      </Section>

      <Section title="2. The short version">
        <ul>
          <li>No account, no sign-up, no email address, no phone number, no payment details.</li>
          <li>No cookies. No analytics. No advertising. No tracking pixels. No social-media or chat widgets. No third-party fonts or scripts.</li>
          <li>Your filters, selected fixtures, target number and saved model estimates stay in <strong>your own browser</strong>. We do not receive them.</li>
          <li>One <strong>optional</strong> feature (real team crests) contacts a third party only if you say yes.</li>
          <li>Our hosting provider sees standard technical request data (see section 4).</li>
        </ul>
      </Section>

      <Section title="3. What we process, why, and on what basis">
        <DataTable
          head={['Data', 'Why', 'Where it lives', 'Basis']}
          rows={[
            [
              'Your last filters (day range, competition, search text), the fixtures you selected, your target number, and model estimates saved before kickoff with their later comparison to verified results',
              'To restore your view, keep your selection when you open a match and come back, and show a model track record.',
              'Only in your browser (localStorage). Never sent to us.',
              'Providing the service you asked for. We do not receive this data, so we are not able to access it.',
            ],
            [
              'Your privacy choice (crests yes/no, date, policy version)',
              'To respect and prove your choice.',
              'Only in your browser.',
              'Legal obligation / consent record.',
            ],
            [
              'IP address, browser type, requested page, time (server request logs)',
              'To deliver the site, keep it secure and fix faults.',
              'Our hosting provider (Vercel). We do not build profiles from it.',
              'Legitimate interests (running and securing the service).',
            ],
            [
              'Your IP address and browser type, sent to football-data.org\'s image server',
              'To display team crests. Only if you chose "Show team crests".',
              'Third party (football-data.org).',
              'Your consent. Withdraw any time (section 7).',
            ],
          ]}
        />
        <p>
          The football data itself (fixtures, results, team names) comes from football-data.org through <strong>our server</strong>. That request contains no information about you; the provider sees our server, not your
          device.
        </p>
      </Section>

      <Section title="4. Hosting and service providers">
        <p>
          The site is hosted by Vercel Inc. Like any web host, Vercel receives and may log technical request data (such as IP address, browser type, URL and time) in order to serve pages and protect the service. We do
          not use Vercel Analytics or any other measurement product, and we do not access these logs to identify visitors. Data may be processed in countries outside Nigeria where Vercel operates. See Vercel's own privacy
          notice for how long it keeps logs and which safeguards it applies. A full list of third parties is on the <Link to="/legal/third-parties">Third-party services &amp; licences</Link> page.
        </p>
      </Section>

      <Section title="5. What we do not do">
        <ul>
          <li>We do not sell or share personal data, and we do not use it for advertising.</li>
          <li>We do not make automated decisions about you. The statistics describe football matches, not people.</li>
          <li>We do not knowingly collect data from children (see section 8).</li>
          <li>We do not send emails or messages, so there is nothing to unsubscribe from. If that ever changes, every message will carry a working unsubscribe link and you will be asked first.</li>
        </ul>
      </Section>

      <Section title="6. Retention">
        <p>
          Data in your browser stays until you delete it (use the buttons below or clear your browser's site data). Server request logs are kept by the hosting provider for the period set by its service terms; we do not keep
          our own copy.
        </p>
      </Section>

      <Section title="7. Your rights and how to use them">
        <p>
          Under the Nigeria Data Protection Act 2023 and, where it applies to you, the EU/UK GDPR, you can ask to be informed about processing, to access your data, correct it, erase it, restrict or object to processing,
          receive it in a portable format, and withdraw consent at any time, and you cannot be made subject to solely automated decisions with significant effects. Because your filters and selections are held on your device, you can
          exercise most of these yourself, instantly:
        </p>
        <div className="mt-3 rounded-xl border border-line bg-surface p-4">
          <p className="mb-3 font-medium">Control your data now</p>
          <DataControls />
          <p className="mt-4 font-medium">Change your crest choice</p>
          <Button className="mt-2" onClick={openChoices}>
            Open privacy choices
          </Button>
          <p className="mt-2 text-sm text-muted">Withdrawing consent is as easy as giving it, and takes effect immediately.</p>
        </div>
        <h3>Requests about data we might hold on servers</h3>
        <p>
          We hold no personal data about you on our own systems. If you believe we do, or you want to ask about hosting logs, email{' '}
          <EmailLink address={BUSINESS.privacyEmail} subject="Privacy request" /> with the subject "Privacy request" and tell us what you want (access, deletion, correction, objection). We may need to confirm it is you before
          acting. We aim to answer within <strong>{BUSINESS.requestResponseDays} days</strong>. If you are unhappy with our response you may complain to the Nigeria Data Protection Commission or to the data protection
          authority where you live.
        </p>
      </Section>

      <Section title="8. Age">
        <p>
          MatchPulse AI is intended for people aged <strong>18 or over</strong>, because football statistics are often used by people who bet. It does not offer betting or betting advice. We do not knowingly collect personal
          data from anyone under 18, and the service does not ask for any. If a parent or guardian believes a child has given us personal data, contact us and we will delete it.
        </p>
      </Section>

      <Section title="9. Security">
        <p>
          The site is served over HTTPS. The football-data.org key is kept on the server and is never sent to your browser. The site is sent with security headers that stop it loading scripts or images from places we
          have not listed. No system is perfectly secure, and we cannot guarantee that it is.
        </p>
      </Section>

      <Section title="10. Changes">
        <p>If we change what we collect, we will update this page and its date, and ask for your choice again where consent is needed.</p>
      </Section>
    </LegalLayout>
  )
}

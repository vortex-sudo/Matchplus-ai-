import { Link } from 'react-router-dom'
import { BUSINESS } from '@/config/business'
import { EmailLink, LegalLayout, OperatorBlock, Section } from './LegalLayout'

export function AccessibilityStatement() {
  return (
    <LegalLayout title="Accessibility statement" intro="We want MatchPulse AI to be usable by everyone, including people who use keyboards, screen readers, magnification or reduced motion.">
      <Section title="Our target">
        <p>We aim to meet the Web Content Accessibility Guidelines (WCAG) 2.2 at level AA.</p>
      </Section>

      <Section title="What we have done">
        <ul>
          <li>Text and controls meet the contrast minimums (4.5:1 for text, 3:1 for control borders and graphics). A test checks our colour pairs.</li>
          <li>Everything works with a keyboard. A "Skip to main content" link comes first, focus is clearly visible, and tab lists use arrow keys.</li>
          <li>Recent form is shown as shapes and letters, not colour alone, and every figure is also given as text and numbers.</li>
          <li>Pages have headings, landmarks and titles, and charts have a text alternative or a table.</li>
          <li>Animations stop if your device is set to reduce motion. The layout is responsive and text is sized in relative units, so it follows your browser's zoom and font settings.</li>
          <li>Automated checks (axe-core) run on the main pages in our tests.</li>
        </ul>
      </Section>

      <Section title="Known limits">
        <ul>
          <li>Automated tests find only some problems. This site has <strong>not</strong> yet had an independent accessibility audit or testing by people using screen readers.</li>
          <li>Team crests and charts are visual aids. Their information is always repeated as text, but some chart summaries are brief.</li>
          <li>Times are shown in your chosen time zone and may be unfamiliar to some users.</li>
        </ul>
      </Section>

      <Section title="Tell us about a barrier">
        <p>
          Email <EmailLink address={BUSINESS.contactEmail} subject="Accessibility feedback" /> and tell us the page, what you tried, and what assistive technology you use. We will reply with what we can do. See also{' '}
          <Link to="/legal/contact">Contact</Link>.
        </p>
      </Section>
    </LegalLayout>
  )
}

export function ContactPage() {
  return (
    <LegalLayout title="Contact & business details" intro="Who runs MatchPulse AI and how to reach us.">
      <Section title="Business details">
        <OperatorBlock />
      </Section>
      <Section title="What to contact us about">
        <ul>
          <li>Privacy or data requests: <EmailLink address={BUSINESS.privacyEmail} subject="Privacy request" /> (see the <Link to="/legal/privacy">Privacy Policy</Link>).</li>
          <li>Accessibility problems: see the <Link to="/legal/accessibility">Accessibility statement</Link>.</li>
          <li>Anything else: <EmailLink address={BUSINESS.contactEmail} />.</li>
        </ul>
        <p>We will not ask for passwords, card details or bank details by email.</p>
      </Section>
    </LegalLayout>
  )
}

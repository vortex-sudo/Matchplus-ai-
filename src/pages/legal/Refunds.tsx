import { Link } from 'react-router-dom'
import { EmailLink, LegalLayout, Section } from './LegalLayout'
import { BUSINESS } from '@/config/business'

export function Refunds() {
  return (
    <LegalLayout title="Refund Policy" intro="MatchPulse AI is free, so there is currently nothing to refund.">
      <Section title="Right now">
        <ul>
          <li>No payment is requested or accepted anywhere in the service.</li>
          <li>There are no subscriptions, one-off purchases, credits, tips, booking fees or processing fees.</li>
          <li>We never ask for card, bank or mobile-money details. If anything on a site claiming to be MatchPulse AI asks for them, it is not us. Please tell us.</li>
        </ul>
      </Section>

      <Section title="If paid features are ever added">
        <p>Before anyone is charged we will:</p>
        <ul>
          <li>show the full price in naira (or the local currency), including all taxes and fees, before you confirm;</li>
          <li>explain any renewal, trial or cancellation terms in plain words, with cancelling as easy as signing up;</li>
          <li>publish a refund and cancellation policy here that sets out when and how you can get your money back, and that does not reduce the rights you have under consumer protection law;</li>
          <li>ask for your agreement separately from other consents, with nothing pre-selected.</li>
        </ul>
      </Section>

      <Section title="Questions or concerns">
        <p>
          If you believe you were charged in connection with MatchPulse AI, email <EmailLink address={BUSINESS.contactEmail} subject="Unexpected charge" /> straight away and contact your bank or payment provider. See also
          the <Link to="/legal/terms">Terms of Service</Link>.
        </p>
      </Section>
    </LegalLayout>
  )
}

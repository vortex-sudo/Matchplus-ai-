import { Link } from 'react-router-dom'
import { BUSINESS } from '@/config/business'
import { EmailLink, LegalLayout, OperatorBlock, Section } from './LegalLayout'

export function Terms() {
  return (
    <LegalLayout title="Terms of Service" intro="These terms apply when you use MatchPulse AI. They are written in plain language. If you do not agree, please do not use the service.">
      <Section title="1. Who we are">
        <OperatorBlock />
      </Section>

      <Section title="2. What the service is, and is not">
        <ul>
          <li>MatchPulse AI shows football fixtures, results, live scores and <strong>statistics counted from past results</strong> (such as recent form, goals scored and conceded, and head-to-head records) and, where enough data exists, an independent <strong>statistical estimate</strong> of the likely outcome, all from a third-party data source. Where your data plan includes market odds, they are shown as market information with the probabilities they imply.</li>
          <li>
            It is an information tool. It is <strong>not</strong> betting, financial, legal or professional advice, and it is not a gambling service. It does not take bets, deposits or payments, and it does not recommend that
            you bet.
          </li>
          <li><strong>Nothing here is a prediction or a guarantee.</strong> Model estimates are statistical estimates made from past results, not forecasts we stand behind. A difference between an estimate and the market is not a tip, a sign of value or a likely profit. Past results do not determine future ones, and football is uncertain.</li>
          <li>The statistics leave out injuries, line-ups, suspensions, weather and many other things that affect a match. Where the data source does not provide a statistic, we say so rather than estimate it.</li>
          <li>We are not affiliated with any football club, league, bookmaker or data provider. Names and crests belong to their owners and are shown only to identify teams.</li>
        </ul>
      </Section>

      <Section title="3. Who can use it">
        <p>
          You must be <strong>18 or over</strong>. If gambling is part of your life, set limits you can afford, never chase losses, and seek help from a licensed support service in your country if it stops being fun.
        </p>
      </Section>

      <Section title="4. Cost">
        <p>
          The service is <strong>free</strong>. There are no accounts, subscriptions, in-app purchases, auto-renewals, booking or processing fees, or hidden charges. If we ever introduce paid features we will say so clearly before
          you are charged, show the full price including taxes and fees, and update our <Link to="/legal/refunds">Refund Policy</Link>.
        </p>
      </Section>

      <Section title="5. Accuracy and availability of data">
        <p>
          Fixtures, scores, statuses and team details come from a third party and can be wrong, late or missing, especially live scores on the free data plan. We show when data was last updated. We may change, pause or
          withdraw any part of the service at any time without notice.
        </p>
      </Section>

      <Section title="6. Acceptable use">
        <ul>
          <li>Do not attack, overload or probe the service, or try to bypass its rate limits or security.</li>
          <li>Do not use automated tools to copy the service's data in bulk or to resell it.</li>
          <li>Do not present our statistics as guaranteed outcomes or "sure tips" to others.</li>
          <li>Do not use the service for anything unlawful.</li>
        </ul>
      </Section>

      <Section title="7. Intellectual property and licences">
        <p>
          The MatchPulse AI interface and original text are owned by the operator. The service is built with open-source software under its own licences (listed on the{' '}
          <Link to="/legal/third-parties">Third-party services &amp; licences</Link> page). Football data is provided by football-data.org and remains subject to its terms. Team names and crests are trademarks of their owners.
          Nothing here grants you rights to them.
        </p>
      </Section>

      <Section title="8. Your data">
        <p>How we handle personal data is described in the <Link to="/legal/privacy">Privacy Policy</Link> and <Link to="/legal/cookies">Cookie Policy</Link>.</p>
      </Section>

      <Section title="9. Liability">
        <p>
          The service is provided "as is". To the extent the law allows, we are not liable for losses arising from your use of, or reliance on, the service, including any decision to place a bet. Nothing in these terms
          excludes or limits liability that cannot lawfully be excluded or limited, or your statutory consumer rights.
        </p>
      </Section>

      <Section title="10. Changes and ending">
        <p>We may update these terms; the date at the top shows the latest version. Continued use after a change means you accept it. You can stop using the service at any time, and we can suspend access if these terms are broken.</p>
      </Section>

      <Section title="11. Law and disputes">
        <p>
          These terms are governed by the laws of {BUSINESS.governingLaw}. Local mandatory consumer protections where you live still apply. Please contact us first at <EmailLink address={BUSINESS.contactEmail} /> so we can
          try to resolve any problem.
        </p>
      </Section>
    </LegalLayout>
  )
}

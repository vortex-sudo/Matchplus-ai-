import licenses from '@/legal/licenses.json'
import { DataTable, LegalLayout, Section } from './LegalLayout'

interface Pkg {
  name: string
  version: string
  license: string
  homepage: string
  scope: string
}
const packages = (licenses as { generatedAt: string; packages: Pkg[] }).packages
const shipped = packages.filter((p) => p.scope.startsWith('Included'))
const tooling = packages.filter((p) => !p.scope.startsWith('Included'))

const row = (p: Pkg) => [p.name, p.version, p.license, p.homepage ? <a key="h" href={p.homepage} rel="noreferrer noopener" target="_blank">{p.homepage.replace(/^https?:\/\//, '')}</a> : '—']

export function ThirdParties() {
  return (
    <LegalLayout title="Third-party services & licences" intro="Everything outside our own code that touches the service or your data, and the licences of the software we use.">
      <Section title="1. Services">
        <DataTable
          head={['Service', 'What it does', 'What it receives']}
          rows={[
            ['Vercel (hosting)', 'Serves the website and the small server function that fetches football data.', 'Standard request data: IP address, browser type, URL, time.'],
            ['football-data.org (data)', 'Source of fixtures, results, team names and crest images.', 'Our server\'s requests, carrying our API key. No visitor data. Only if you opt in, your browser also loads crest images from its image server, which then sees your IP address and browser type.'],
          ]}
        />
      </Section>

      <Section title="2. What we do not use">
        <p>
          No analytics or tag managers, advertising or retargeting networks, social-media buttons or pixels, chat or support widgets, payment processors, maps, video embeds, A/B-testing tools, session recording,
          error-tracking services, CAPTCHA services, or third-party fonts. The site loads scripts only from its own address, which its security headers enforce.
        </p>
      </Section>

      <Section title="3. Data and trademarks">
        <p>
          Football data is provided by <a href="https://www.football-data.org" rel="noreferrer noopener" target="_blank">football-data.org</a> and remains subject to its terms. Team names and crests are trademarks of their
          owners, used only to identify teams. We have no affiliation with, or endorsement from, any club, league or provider. We show no stock photos or illustrations that imply otherwise.
        </p>
      </Section>

      <Section title="4. Open-source software in the website">
        <p>Direct dependencies only. Their own dependencies, and their licences, are recorded in the project's package-lock file. Generated {(licenses as { generatedAt: string }).generatedAt}.</p>
        <DataTable head={['Package', 'Version', 'Licence', 'Home']} rows={shipped.map(row)} />
      </Section>

      <Section title="5. Build and test tools (not sent to visitors)">
        <DataTable head={['Package', 'Version', 'Licence', 'Home']} rows={tooling.map(row)} />
      </Section>
    </LegalLayout>
  )
}

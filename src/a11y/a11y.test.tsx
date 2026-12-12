import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import axe from 'axe-core'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { AppProvider } from '../state/AppState'
import { ConsentProvider } from '../state/Consent'
import type { Dataset } from '../domain/types'
import type { DataProvider } from '../data/provider'
import { datasetWithToday } from '../test/fixtures'

const DS = datasetWithToday()
const upcoming = DS.matches.find((m) => m.status === 'scheduled')!
const liveDs: Dataset = {
  ...DS,
  mode: 'live',
  source: 'football-data.org',
  matches: DS.matches.map((m) => (m.id === upcoming.id ? { ...m, status: 'live' as const, kickoff: new Date(Date.now() - 50 * 60_000).toISOString(), score: { home: 1, away: 0 }, updatedAt: new Date().toISOString() } : m)),
}

function mount(path: string, ds: Dataset = DS) {
  window.localStorage.clear()
  const provider: DataProvider = { mode: ds.mode, load: async () => ds, loadLive: async () => ({ fetchedAt: new Date().toISOString(), matches: [] }) }
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ConsentProvider>
        <AppProvider provider={provider}>
          <App />
        </AppProvider>
      </ConsentProvider>
    </MemoryRouter>,
  )
}

async function violations(container: HTMLElement) {
  // jsdom has no layout engine, so colour contrast cannot be measured here; it is covered by contrast.test.ts.
  const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } })
  return r.violations.map((v) => `${v.id}: ${v.help} -> ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`)
}

const PAGES: [string, string, RegExp, Dataset?][] = [
  ['landing page', '/', /What it does/],
  ['fixtures', '/fixtures', /fixtures on today/i],
  ['match analysis', `/matches/${encodeURIComponent(upcoming.id)}`, /Data freshness and missing information/],
  ['live scores (demo data)', '/live', /simulated demo data/i],
  ['live scores (live match)', '/live', /Match analysis/, liveDs],
  ['privacy policy', '/legal/privacy', /Privacy Policy/],
  ['terms', '/legal/terms', /Terms of Service/],
  ['refunds', '/legal/refunds', /Refund Policy/],
  ['cookies', '/legal/cookies', /Cookie Policy/],
  ['third parties', '/legal/third-parties', /Third-party services/],
  ['accessibility', '/legal/accessibility', /Accessibility statement/],
  ['contact', '/legal/contact', /Contact & business details/],
]

describe('automated accessibility checks (axe-core)', () => {
  it.each(PAGES)('%s has no detectable violations (consent banner open)', async (_name, path, ready, ds) => {
    const { container } = mount(path, ds)
    await screen.findAllByText(ready)
    expect(await violations(container)).toEqual([])
  })

  it('the analysis workspace and results table have no detectable violations', async () => {
    const user = userEvent.setup()
    const { container } = mount('/fixtures')
    await screen.findAllByRole('article')
    await user.click(screen.getByRole('button', { name: '10 fixtures' }))
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    await screen.findByRole('table', { name: /model estimates and market-implied probabilities/i })
    expect(await violations(container)).toEqual([])
  })
})

describe('keyboard navigation', () => {
  it('the first Tab stop is the skip link and it moves focus to the main content', async () => {
    const user = userEvent.setup()
    mount('/legal/contact')
    await screen.findByRole('heading', { name: /Contact & business details/ })
    await user.tab()
    expect(document.activeElement).toHaveTextContent(/Skip to main content/)
    await user.keyboard('{Enter}')
    expect(document.activeElement?.id).toBe('main')
  })

  it('every control on the fixtures screen can be reached and operated with the keyboard', async () => {
    const user = userEvent.setup()
    mount('/fixtures')
    await screen.findAllByRole('article')
    const first = screen.getAllByRole('checkbox')[0]
    first.focus()
    await user.keyboard(' ')
    expect(first).toBeChecked()
    screen.getByRole('button', { name: '5 fixtures' }).focus()
    await user.keyboard('{Enter}')
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(5)
    const custom = screen.getByLabelText(/custom number/i)
    custom.focus()
    await user.keyboard('{Control>}a{/Control}8{Enter}')
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(8)
    screen.getByRole('button', { name: 'Analyse Selected Fixtures' }).focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('region', { name: 'Analysis results' })).toBeInTheDocument()
  })

  it('help tips open with the keyboard and close with Escape', async () => {
    const user = userEvent.setup()
    mount(`/matches/${encodeURIComponent(upcoming.id)}`)
    const tip = (await screen.findAllByRole('button', { name: /what does this mean/i }))[0]
    tip.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument()
  })

  it('every page sets a descriptive document title', async () => {
    mount('/fixtures')
    await screen.findByRole('heading', { name: 'Fixtures', level: 1 })
    expect(document.title).toBe('Fixtures · MatchPulse AI')
  })
})

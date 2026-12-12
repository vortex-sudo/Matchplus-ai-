import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { AppProvider } from '../state/AppState'
import { ConsentProvider } from '../state/Consent'
import type { Dataset, Match } from '../domain/types'
import { datasetWithFixtures, withOdds } from '../test/fixtures'

function mount(ds: Dataset, match: Match) {
  window.localStorage.clear()
  return render(
    <MemoryRouter initialEntries={[`/matches/${encodeURIComponent(match.id)}`]}>
      <ConsentProvider>
        <AppProvider provider={{ mode: ds.mode, load: async () => ds }}>
          <App />
        </AppProvider>
      </ConsentProvider>
    </MemoryRouter>,
  )
}

const liveDs = (ds: Dataset): Dataset => ({ ...ds, mode: 'live', source: 'football-data.org' })
const target = (ds: Dataset) => ds.matches.find((m) => m.status === 'scheduled')!
const oddsTable = () => screen.getByRole('table', { name: /match result decimal odds/i })
const rowFor = (label: string) => within(oddsTable()).getByRole('rowheader', { name: label }).closest('tr')!

describe('Match Analysis layout', () => {
  it('puts the odds panel directly below the match header, before form and statistics, then the explanation', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(liveDs(base), [m.id]), m)
    await screen.findByRole('heading', { name: 'Odds & Market Information' })
    const order = ['Odds & Market Information', 'Form and statistics', 'Analysis explanation'].map((n) => screen.getByRole('heading', { name: n }))
    for (let i = 0; i < order.length - 1; i++) {
      expect(order[i].compareDocumentPosition(order[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    }
    const header = screen.getByText('Data retrieved').closest('dl')!
    expect(header.compareDocumentPosition(order[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows each 1X2 outcome with its decimal odds (large) and the implied probability 1 / O', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(liveDs(base), [m.id], { home: 2.0, draw: 3.5, away: 4.0 }), m)
    await screen.findByRole('table', { name: /match result decimal odds/i })
    expect(within(rowFor('Home win')).getByText('2.00')).toBeInTheDocument()
    expect(within(rowFor('Home win')).getByText('50.0%')).toBeInTheDocument()
    expect(within(rowFor('Draw')).getByText('3.50')).toBeInTheDocument()
    expect(within(rowFor('Draw')).getByText('28.6%')).toBeInTheDocument()
    expect(within(rowFor('Away win')).getByText('4.00')).toBeInTheDocument()
    expect(within(rowFor('Away win')).getByText('25.0%')).toBeInTheDocument()
    // the decimal odds are the visually dominant figure in the row
    expect(within(rowFor('Home win')).getByText('2.00').className).toMatch(/text-xl font-bold/)
  })

  it('explains decimal odds and implied probability in plain English, through accessible tooltips', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(liveDs(base), [m.id]), m)
    await screen.findByRole('table', { name: /match result decimal odds/i })
    const decimalTip = within(oddsTable()).getByRole('columnheader', { name: /decimal odds/i }).querySelector('button')!
    expect(decimalTip).toHaveAccessibleName('What does this mean?')
    decimalTip.focus()
    expect(decimalTip).toHaveAttribute('aria-expanded', 'false')
    const impliedTip = within(oddsTable()).getByRole('columnheader', { name: /implied probability/i }).querySelector('button')!
    impliedTip.click()
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/1 divided by the decimal odds.*2\.00.*50%.*not a guarantee/s)
  })

  it('says the odds are a market, names the source, and says other markets are not supplied', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(liveDs(base), [m.id]), m)
    await screen.findByRole('table', { name: /match result decimal odds/i })
    const panel = screen.getByRole('heading', { name: 'Odds & Market Information' }).closest('section')!
    expect(within(panel).getByText(/Match result \(1X2\)\. Source: football-data\.org/)).toBeInTheDocument()
    expect(within(panel).getByText(/over\/under goals, both teams to score and double chance, are not supplied/)).toBeInTheDocument()
    expect(within(panel).queryByText(/over\/under goals?:/i)).not.toBeInTheDocument()
  })

  it('never calculates a probability from an invalid price, and says no valid odds were supplied', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    const bad = withOdds(liveDs(base), [m.id], { home: 0.9, draw: 3.5, away: 4.0 })
    mount(bad, m)
    expect(await screen.findByText(/did not supply valid odds for this match/)).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: /match result decimal odds/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/%/, { selector: 'td' })).not.toBeInTheDocument()
  })

  it('shows an explicit not-in-plan state rather than an empty or misleading table', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount({ ...liveDs(base), oddsStatus: 'not_in_plan' }, m)
    expect(await screen.findByText(/aren't included in your current football-data\.org plan/)).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: /match result decimal odds/i })).not.toBeInTheDocument()
  })

  it('labels odds from demo data as simulated', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(base, [m.id]), m)
    await screen.findByRole('table', { name: /match result decimal odds/i })
    const panel = screen.getByRole('heading', { name: 'Odds & Market Information' }).closest('section')!
    expect(within(panel).getByText('Simulated demo data')).toBeInTheDocument()
  })

  it('shows the data source and when the data was retrieved in the match header', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(liveDs(base), m)
    const dl = (await screen.findByText('Data retrieved')).closest('dl')!
    expect(within(dl).getByText('football-data.org')).toBeInTheDocument()
    expect(within(dl).getByText(/just now|ago/)).toBeInTheDocument()
  })
it('has a jump bar to each section, and each target exists on the page', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(liveDs(base), [m.id]), m)
    await screen.findByRole('heading', { name: 'Odds & Market Information' })
    const nav = screen.getByRole('navigation', { name: 'On this page' })
    const links = within(nav).getAllByRole('link').map((a) => a.getAttribute('href'))
    expect(links).toEqual(['#odds', '#form', '#explain'])
    links.forEach((href) => expect(document.querySelector(href!)).not.toBeNull())
  })

  it('animates each implied-probability bar, and hides the decorative bar from assistive technology', async () => {
    const base = datasetWithFixtures(4, 2, 1)
    const m = target(base)
    mount(withOdds(liveDs(base), [m.id], { home: 2.0, draw: 3.5, away: 4.0 }), m)
    await screen.findByRole('table', { name: /match result decimal odds/i })
    const bars = oddsTable().querySelectorAll('.mp-grow-x')
    expect(bars).toHaveLength(3)
    expect((bars[0] as HTMLElement).style.width).toBe('50%')
    expect(bars[0].closest('[aria-hidden="true"]')).not.toBeNull()
  })
})

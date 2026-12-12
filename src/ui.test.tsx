import { describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from './App'
import { AppProvider } from './state/AppState'
import { ConsentProvider } from './state/Consent'
import { ProviderError, type DataProvider } from './data/provider'
import type { Dataset, HeadToHeadMeeting } from './domain/types'
import { datasetWithFixtures, datasetWithToday, LATER_COUNT, TODAY_COUNT, withOdds } from './test/fixtures'

const ok = (d: Dataset = datasetWithToday(), extra: Partial<DataProvider> = {}): DataProvider => ({ mode: d.mode, load: async () => d, ...extra })

function mount(path: string, provider: DataProvider) {
  window.localStorage.clear()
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

const rows = () => screen.getAllByRole('article')
/** A counter in the analysis workspace (Target / Selected / Eligible / Remaining). */
const counter = (label: string) => {
  const ws = screen.getByRole('region', { name: 'Analysis workspace' })
  return within(ws).getByText(label, { selector: 'dt' }).nextElementSibling!.textContent
}
const pick = (user: ReturnType<typeof userEvent.setup>, n: number) => user.click(screen.getByRole('button', { name: `${n} fixtures` }))

describe('Fixtures (the main screen)', () => {
  it('shows a loading state, then today\'s fixtures grouped by competition, each with its status', async () => {
    mount('/fixtures', ok())
    expect(screen.getByRole('status')).toHaveTextContent(/loading/i)
    await screen.findAllByRole('article')
    expect(rows()).toHaveLength(TODAY_COUNT)
    expect(screen.getAllByRole('region', { name: /demo premier division|demo championship/i })).toHaveLength(2)
    expect(screen.getAllByText('Scheduled').length).toBe(TODAY_COUNT)
    expect(screen.getByText(/12 fixtures on today/i)).toBeInTheDocument()
  })

  it('every row names both teams and links to its analysis', async () => {
    mount('/fixtures', ok())
    const [first] = await screen.findAllByRole('article')
    expect(first).toHaveAccessibleName(/ v /)
    expect(within(first).getByRole('link', { name: /open analysis/i })).toHaveAttribute('href', expect.stringMatching(/^\/matches\//))
  })

  it('moves between days and offers the nearest day with fixtures when a day is empty', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    await user.click(screen.getByRole('button', { name: /next day/i }))
    expect(await screen.findByText('No fixtures found')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /previous matches/i }))
    expect(await screen.findAllByRole('article')).toHaveLength(TODAY_COUNT)
  })

  it('"Next 7 days" lists the later fixtures too', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    await user.selectOptions(screen.getByLabelText('Show'), 'week')
    await waitFor(() => expect(rows()).toHaveLength(TODAY_COUNT + LATER_COUNT))
  })

  it('filters by competition and by team search, and says when nothing matches', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    await user.selectOptions(screen.getByLabelText('Competition'), 'demo-champ')
    await waitFor(() => expect(rows()).toHaveLength(6))
    await user.selectOptions(screen.getByLabelText('Competition'), 'all')
    const search = screen.getByLabelText('Search teams')
    await user.type(search, 'Zzzz')
    expect(await screen.findByText('No fixtures found')).toBeInTheDocument()
    await user.clear(search)
    await user.type(search, 'Alpha')
    await waitFor(() => expect(rows().length).toBeGreaterThan(0))
    rows().forEach((r) => expect(r).toHaveTextContent(/Alpha City/))
  })

  it('shows an honest error and does not fall back to fake data', async () => {
    mount('/fixtures', { mode: 'live', load: async () => { throw new ProviderError('Rate limited', 'rate_limited') } })
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load football data/)
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})

describe('analysis workspace: selecting fixtures to analyse', () => {
  const all4 = () => [counter('Target'), counter('Selected'), counter('Eligible'), counter('Remaining')]

  it('offers 5, 10, 20 and 40 as targets, plus a custom number', async () => {
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    const group = screen.getByRole('group', { name: /target number of fixtures/i })
    expect(within(group).getAllByRole('button').map((b) => b.textContent)).toEqual(['5 fixtures', '10 fixtures', '20 fixtures', '40 fixtures'])
    expect(screen.getByLabelText(/custom number/i)).toBeInTheDocument()
  })

  it('selecting a target picks that many real fixtures and keeps the counters in step', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    expect(all4()).toEqual(['10', '0', '12', '10'])
    await pick(user, 5)
    expect(all4()).toEqual(['5', '5', '12', '0'])
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(5)
    expect(screen.getByText('Target: 5. Selected the first 5 of 12 eligible fixtures.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Selected fixtures (5)' })).toBeInTheDocument()
  })

  it('40 requested but only 12 exist: selects exactly those 12, says so, and invents nothing', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    await pick(user, 40)
    expect(all4()).toEqual(['40', '12', '12', '28'])
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(12)
    expect(screen.getByText(/Only 12 eligible fixtures match this date range and these filters, so all 12 are selected\. The other 28 could not be found/)).toBeInTheDocument()
    expect(screen.getByText(/12 eligible fixtures in this date range and these filters, 28 fewer than your target of 40/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Selected fixtures (12)' })).toBeInTheDocument()
  })

  it('selects a full 40 when 45 real fixtures are in range, and stops at 40', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithFixtures(45, 25)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await waitFor(() => expect(rows()).toHaveLength(45))
    await pick(user, 40)
    expect(all4()).toEqual(['40', '40', '45', '0'])
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(40)
    expect(screen.getByRole('heading', { name: 'Selected fixtures (40)' })).toBeInTheDocument()
    expect(screen.getByText(/Target reached/)).toBeInTheDocument()
    // the five fixtures beyond the target cannot be added without raising it
    const unchecked = screen.getAllByRole('checkbox', { checked: false })
    expect(unchecked).toHaveLength(5)
    unchecked.forEach((c) => expect(c).toBeDisabled())
  })

  it('40 requested but only 23 eligible: shows 23, explains the shortfall of 17, and analyses exactly 23', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithFixtures(23, 10, 1)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await waitFor(() => expect(rows()).toHaveLength(23))
    await pick(user, 40)
    expect(all4()).toEqual(['40', '23', '23', '17'])
    expect(screen.getByText(/Only 23 eligible fixtures .*all 23 are selected\. The other 17 could not be found/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    const results = await screen.findByRole('region', { name: 'Analysis results' })
    expect(within(results).getByText(/Analysed/).textContent).toMatch(/Analysed 23 of 23 selected fixtures/)
    expect(within(within(results).getByRole('table')).getAllByRole('row')).toHaveLength(23 + 1)
  })

  it('analysing 40 selected fixtures produces 40 result rows, each from its own calculation', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithFixtures(45, 25, 1)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await waitFor(() => expect(rows()).toHaveLength(45))
    await pick(user, 40)
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    const results = await screen.findByRole('region', { name: 'Analysis results' })
    const table = within(results).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(41)
    expect(within(results).getByText(/Analysed/).textContent).toMatch(/Analysed 40 of 40 selected fixtures/)
    expect(within(table).getAllByText('Model estimate').length).toBeGreaterThan(10)
    // The wide table scrolls inside its own wrapper. The wrapper must be positioned, or the table's visually-hidden labels
    // escape it and make the whole page scroll sideways on a phone (found and fixed in a real browser check).
    expect(table.closest('.overflow-x-auto')).toHaveClass('relative')
    // simulated data is labelled as such, and there are no invented odds
    expect(within(results).getByText(/These results use simulated demo data/)).toBeInTheDocument()
    expect(within(results).getAllByText('No odds')).toHaveLength(40)
    expect(within(results).getAllByText(/Demo data has no market odds, and none are invented/).length).toBeGreaterThan(0)
    // pre-kickoff forecasts were saved for the track record
    expect(within(results).getByText(/40 forecasts saved in this browser before kickoff/)).toBeInTheDocument()
  })

  it('does not save the same forecast twice when the analysis is run again', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithFixtures(8, 4, 1)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await pick(user, 5)
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    expect(await screen.findByText(/5 forecasts saved in this browser before kickoff\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    expect(await screen.findByText(/0 forecasts saved in this browser before kickoff, 5 already saved earlier \(kept unchanged\)/)).toBeInTheDocument()
  })

  it('accepts a custom target and rejects invalid ones without changing the selection', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    const box = screen.getByLabelText(/custom number/i)
    await user.type(box, '7')
    await user.click(screen.getByRole('button', { name: 'Set' }))
    expect([counter('Target'), counter('Selected')]).toEqual(['7', '7'])

    for (const [bad, message] of [
      ['0', /at least 1/],
      ['abc', /whole number/],
      ['2.5', /whole number/],
      ['101', /at most 100/],
      ['', /enter a number/i],
    ] as const) {
      await user.clear(box)
      if (bad) await user.type(box, bad)
      await user.click(screen.getByRole('button', { name: 'Set' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(message)
      expect(counter('Target')).toBe('7') // unchanged
      expect(box).toHaveAttribute('aria-invalid', 'true')
    }
    await user.clear(box)
    await user.type(box, '12')
    await user.click(screen.getByRole('button', { name: 'Set' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect([counter('Target'), counter('Selected')]).toEqual(['12', '12'])
  })

  it('respects filters: only fixtures matching the search are eligible', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    await user.type(screen.getByLabelText('Search teams'), 'Alpha')
    await waitFor(() => expect(rows().length).toBeLessThan(TODAY_COUNT))
    const eligible = rows().length
    await pick(user, 10)
    expect(counter('Eligible')).toBe(String(eligible))
    expect(counter('Selected')).toBe(String(eligible))
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(eligible)
  })

  it('postponed fixtures are shown but are not eligible and cannot be selected', async () => {
    const user = userEvent.setup()
    const d = datasetWithToday()
    const first = d.matches.find((m) => m.status === 'scheduled')!
    mount('/fixtures', ok({ ...d, matches: d.matches.map((m) => (m.id === first.id ? { ...m, status: 'postponed' as const } : m)) }))
    await screen.findAllByRole('article')
    expect(counter('Eligible')).toBe('11')
    expect(screen.getByText(/1 postponed or cancelled, not eligible/)).toBeInTheDocument()
    expect(screen.getAllByRole('checkbox')).toHaveLength(11)
    await pick(user, 40)
    expect(counter('Selected')).toBe('11')
  })

  it('lets you tick, untick, remove and clear fixtures, and never lists one twice', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    const boxes = screen.getAllByRole('checkbox')
    await user.click(boxes[0])
    await user.click(boxes[1])
    expect(counter('Selected')).toBe('2')
    await user.click(boxes[1])
    expect(counter('Selected')).toBe('1')
    await user.click(boxes[1])
    await user.click(boxes[2])
    expect(counter('Selected')).toBe('3')
    const list = screen.getByRole('heading', { name: 'Selected fixtures (3)' }).parentElement!.parentElement!
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    await user.click(within(list).getAllByRole('button', { name: /remove .* from the selection/i })[0])
    expect(counter('Selected')).toBe('2')
    expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(counter('Selected')).toBe('0')
    expect(screen.getByText(/No fixtures selected yet/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Analyse Selected Fixtures' })).toBeDisabled()
  })

  it('sorts the selected fixtures by kickoff, earliest or latest first', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithFixtures(6, 6, 1)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await pick(user, 5)
    const order = () => {
      const h = screen.getByRole('heading', { name: 'Selected fixtures (5)' }).parentElement!.parentElement!
      return within(h).getAllByRole('listitem').map((li) => li.textContent)
    }
    const early = order()
    await user.click(screen.getByRole('button', { name: /kickoff: earliest first/i }))
    expect(order()).toEqual([...early].reverse())
    expect(screen.getByRole('button', { name: /kickoff: latest first/i })).toBeInTheDocument()
  })

  it('keeps the selection and target after opening a match and coming back', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    await pick(user, 10)
    expect(counter('Selected')).toBe('10')
    const [first] = screen.getAllByRole('article')
    await user.click(within(first).getByRole('link', { name: /open analysis/i }))
    await screen.findByRole('heading', { name: /in plain english/i })
    await user.click(screen.getAllByRole('link', { name: /^fixtures$/i })[0])
    await screen.findAllByRole('article')
    expect([counter('Target'), counter('Selected')]).toEqual(['10', '10'])
  })
})

describe('analysis results', () => {
  it('sorts by a chosen column and tells assistive technology which way', async () => {
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithFixtures(8, 4, 1)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await pick(user, 10)
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    const results = await screen.findByRole('region', { name: 'Analysis results' })
    const kickoff = within(results).getByRole('columnheader', { name: /kickoff/i })
    expect(kickoff).toHaveAttribute('aria-sort', 'ascending')
    await user.click(within(kickoff).getByRole('button', { name: /\(sort\)/ }))
    expect(kickoff).toHaveAttribute('aria-sort', 'descending')
    const home = within(results).getByRole('columnheader', { name: /model estimate \(home/i })
    await user.click(within(home).getByRole('button', { name: /\(sort\)/ }))
    expect(home).toHaveAttribute('aria-sort', 'descending')
    expect(kickoff).toHaveAttribute('aria-sort', 'none')
  })

  it('shows the market comparison, margin and a no-opportunity caveat when odds are supplied', async () => {
    const user = userEvent.setup()
    const ds = datasetWithFixtures(6, 3, 1)
    const idsWithOdds = ds.matches.filter((m) => m.status === 'scheduled').slice(0, 3).map((m) => m.id)
    mount('/fixtures', ok(withOdds(ds, idsWithOdds)))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await pick(user, 10)
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    const results = await screen.findByRole('region', { name: 'Analysis results' })
    expect(within(results).getByText(/with market odds/).textContent).toMatch(/3\s*with market odds/)
    expect(within(results).getAllByText(/Odds football-data\.org, margin \d+\.\d%/)).toHaveLength(3)
    expect(within(results).getAllByText('No odds')).toHaveLength(3) // never filled in for fixtures without them
    expect(within(results).getAllByText('model minus market')).toHaveLength(3)
    expect(within(results).getByText(/does not show an opportunity or a likely profit/)).toBeInTheDocument()
  })

  it('says plainly that odds are not in the data plan, rather than showing or estimating any', async () => {
    const user = userEvent.setup()
    const ds = { ...datasetWithFixtures(4, 2, 1), mode: 'live' as const, source: 'football-data.org' as const, oddsStatus: 'not_in_plan' as const }
    mount('/fixtures', ok(ds))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    expect(screen.getByText(/not included in the current data plan/)).toBeInTheDocument()
    await pick(user, 5)
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    const results = await screen.findByRole('region', { name: 'Analysis results' })
    expect(within(results).getByText(/odds are not part of the current plan/)).toBeInTheDocument()
    expect(within(results).queryByText(/These results use simulated demo data/)).not.toBeInTheDocument()
  })

  it('shows supplied odds on the fixture row, with the source and how to read them', async () => {
    const ds = datasetWithFixtures(4, 2, 1)
    const first = ds.matches.find((m) => m.status === 'scheduled')!
    mount('/fixtures', ok(withOdds({ ...ds, mode: 'live' as const, source: 'football-data.org' as const }, [first.id])))
    await userEvent.setup().selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    expect(await screen.findByText(/Market odds \(football-data\.org, decimal, home \/ draw \/ away\)/)).toBeInTheDocument()
    expect(screen.getByText('2.10 / 3.40 / 3.60')).toBeInTheDocument()
    expect(screen.getByText(/supplied for 1 of the 4 fixtures shown/)).toBeInTheDocument()
  })

  it('refuses an estimate where the data is too thin, instead of inventing one', async () => {
    const user = userEvent.setup()
    const ds = datasetWithFixtures(3, 2, 1)
    const thin = { ...ds, matches: ds.matches.filter((m) => m.status !== 'finished') }
    mount('/fixtures', ok(thin))
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await pick(user, 5)
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    const results = await screen.findByRole('region', { name: 'Analysis results' })
    expect(within(results).getAllByText('Not enough data')).toHaveLength(3)
    expect(within(results).getByText(/with a model estimate/).textContent).toMatch(/0\s*with a model estimate/)
    expect(within(results).getByText(/No forecasts were saved/)).toBeInTheDocument()
  })
})

describe('Match analysis', () => {
  async function openFirst() {
    const user = userEvent.setup()
    mount('/fixtures', ok())
    const [first] = await screen.findAllByRole('article')
    await user.click(within(first).getByRole('link', { name: /open analysis/i }))
    await screen.findByRole('heading', { name: /in plain english/i })
  }

  it('has every requested section, in plain English', async () => {
    await openFirst()
    for (const name of [/in plain english/i, /recent results/i, /home and away form/i, /goals scored and conceded/i, /head-to-head/i, /team statistics/i, /data freshness and missing information/i]) {
      expect(screen.getAllByRole('heading', { name }).length).toBeGreaterThan(0)
    }
    expect(document.body.textContent).toMatch(/won \d+, drew \d+ and lost \d+ of their last \d+ match/)
    expect(screen.getAllByRole('button', { name: /what does this mean/i }).length).toBeGreaterThan(3)
  })

  it('shows an independent model estimate that is labelled as an estimate, with its limits', async () => {
    await openFirst()
    expect(screen.getByRole('heading', { name: 'Model estimate' })).toBeInTheDocument()
    expect(document.body.textContent).toMatch(/The model expects about [\d.]+ goals for/)
    expect(document.body.textContent).toMatch(/not the provider's xG/)
    expect(screen.getByRole('heading', { name: /how the estimate was built/i })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /limits and uncertainty/i })).toBeInTheDocument()
    expect(document.body.textContent).toMatch(/Injuries, suspensions and line-ups are not used/)
    expect(document.body.textContent).toMatch(/Model poisson-baseline-[\d.]+\. Uses results up to/)
    // statistics the source does not provide are declared missing, not estimated
    expect(screen.getByText(/Shots, possession and expected goals \(xG\) are not available from this data source/)).toBeInTheDocument()
  })

  it('explains that there are no odds, rather than showing any, when the provider supplied none', async () => {
    await openFirst()
    expect(screen.getByRole('heading', { name: 'Odds & Market Information' })).toBeInTheDocument()
    expect(screen.getByText(/This is simulated demo data, which has no market odds. None are invented./)).toBeInTheDocument()
    expect(screen.queryByText(/Raw implied/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Model estimate compared with the market/)).not.toBeInTheDocument()
  })

  it('shows supplied odds with source, retrieval time, implied-probability maths and the margin explained', async () => {
    const ds = datasetWithFixtures(4, 2, 1)
    const target = ds.matches.find((m) => m.status === 'scheduled')!
    mount(`/matches/${encodeURIComponent(target.id)}`, ok(withOdds(ds, [target.id], { home: 2.0, draw: 3.5, away: 4.0 })))
    await screen.findByRole('heading', { name: 'Odds & Market Information' })
    const table = screen.getByRole('table', { name: /decimal odds and the probabilities they imply/i })
    const row = (name: string) => within(table).getByRole('rowheader', { name }).closest('tr')!
    expect(within(row('Home win')).getByText('2.00')).toBeInTheDocument()
    expect(within(row('Home win')).getByText('50.0%')).toBeInTheDocument() // 1 / 2.00
    expect(within(row('Away win')).getByText('25.0%')).toBeInTheDocument() // 1 / 4.00
    expect(within(row('Draw')).getByText('28.6%')).toBeInTheDocument() // 1 / 3.50
    expect(screen.getByText(/The raw figures add up to 103\.6%, which is 3\.6 points more than 100%\. That excess is the bookmaker's margin/)).toBeInTheDocument()
    expect(screen.getByText(/Match result \(1X2\)\. Source: football-data\.org/)).toBeInTheDocument()
    expect(screen.getByText(/Retrieved /)).toBeInTheDocument()
    expect(screen.getByText(/does not say when these odds were last changed/)).toBeInTheDocument()
    // the model/market comparison is only a comparison of two estimates
    expect(screen.getByRole('heading', { name: /model estimate compared with the market/i })).toBeInTheDocument()
    expect(screen.getByText(/not evidence of an opportunity or a likely profit/)).toBeInTheDocument()
  })

  it('gives no estimate, with the reason, when the data cannot support one', async () => {
    const ds = datasetWithFixtures(3, 2, 1)
    const target = ds.matches.find((m) => m.status === 'scheduled')!
    mount(`/matches/${encodeURIComponent(target.id)}`, ok({ ...ds, matches: ds.matches.filter((m) => m.status !== 'finished') }))
    expect(await screen.findByText('No estimate for this match.')).toBeInTheDocument()
    expect(screen.getByText(/Only 0 completed matches are available/)).toBeInTheDocument()
    expect(screen.queryByText(/The model expects about/)).not.toBeInTheDocument()
  })

  it('reports data freshness and what is missing', async () => {
    await openFirst()
    const section = screen.getByRole('heading', { name: /data freshness and missing information/i }).closest('section')!
    expect(within(section).getByText(/last updated/i)).toBeInTheDocument()
    expect(within(section).getAllByText(/simulated demo data/i).length).toBeGreaterThan(0)
    expect(within(section).getByText(/not provided by this data source/i)).toBeInTheDocument()
  })

  it('shows head-to-head history from the data source when it is available', async () => {
    const meetings: HeadToHeadMeeting[] = [
      { id: 'h1', kickoff: '2026-03-21T15:00:00Z', competitionName: 'Premier League', homeTeamId: 'x', awayTeamId: 'y', homeTeamName: 'Everton FC', awayTeamName: 'Chelsea FC', score: { home: 3, away: 0 } },
    ]
    const user = userEvent.setup()
    mount('/fixtures', ok(datasetWithToday(), { loadHeadToHead: vi.fn(async () => meetings) }))
    const [first] = await screen.findAllByRole('article')
    await user.click(within(first).getByRole('link', { name: /open analysis/i }))
    expect(await screen.findByRole('table', { name: /previous meetings between/i })).toBeInTheDocument()
    expect(screen.getByText('Everton FC')).toBeInTheDocument()
  })

  it('says so, without failing, when the provider has no head-to-head for this match', async () => {
    const ds = datasetWithToday()
    const target = ds.matches.find((m) => m.status === 'scheduled')!
    const pair = new Set([target.homeTeamId, target.awayTeamId])
    // no earlier meetings of these two teams anywhere in the loaded data, so there is nothing to fall back on
    const stripped: Dataset = { ...ds, matches: ds.matches.filter((m) => !(m.status === 'finished' && pair.has(m.homeTeamId) && pair.has(m.awayTeamId))) }
    mount(`/matches/${encodeURIComponent(target.id)}`, ok(stripped, { loadHeadToHead: vi.fn(async () => { throw new ProviderError('nope', 'not_available') }) }))
    expect(await screen.findByText(/Head-to-head history isn't available from the data source for this match/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /in plain english/i })).toBeInTheDocument() // the rest of the page still works
  })

  it('says the provider is busy when head-to-head is rate limited, offers a retry, and the retry works', async () => {
    const ds = datasetWithToday()
    const target = ds.matches.find((m) => m.status === 'scheduled')!
    const pair = new Set([target.homeTeamId, target.awayTeamId])
    const stripped: Dataset = { ...ds, matches: ds.matches.filter((m) => !(m.status === 'finished' && pair.has(m.homeTeamId) && pair.has(m.awayTeamId))) }
    const meetings: HeadToHeadMeeting[] = [
      { id: 'h1', kickoff: '2026-03-21T15:00:00Z', competitionName: 'Premier League', homeTeamId: target.homeTeamId, awayTeamId: target.awayTeamId, homeTeamName: 'Home FC', awayTeamName: 'Away FC', score: { home: 2, away: 0 } },
    ]
    const load = vi
      .fn()
      .mockRejectedValueOnce(new ProviderError('slow down', 'rate_limited'))
      .mockResolvedValue(meetings)
    const user = userEvent.setup()
    mount(`/matches/${encodeURIComponent(target.id)}`, ok(stripped, { loadHeadToHead: load }))
    expect(await screen.findByText(/data provider is busy right now/)).toBeInTheDocument()
    expect(screen.queryByText(/isn't available from the data source/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /try again/i }))
    expect(await screen.findByRole('table', { name: /previous meetings between/i })).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('asks the provider for head-to-head only once per match, however often the page re-renders', async () => {
    const load = vi.fn(async () => [] as HeadToHeadMeeting[])
    const ds = datasetWithToday()
    const target = ds.matches.find((m) => m.status === 'scheduled')!
    const provider = ok(ds, { loadHeadToHead: load })
    mount(`/matches/${encodeURIComponent(target.id)}`, provider)
    await screen.findAllByText(/No previous meetings between these teams/)
    await new Promise((r) => setTimeout(r, 100))
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('a finished match uses only results from before kickoff', async () => {
    const ds = datasetWithToday()
    const done = ds.matches.filter((m) => m.status === 'finished').slice(-1)[0]
    mount(`/matches/${encodeURIComponent(done.id)}`, ok(ds))
    await screen.findByRole('heading', { name: /in plain english/i })
    expect(document.body.textContent).toMatch(/use only matches played before this one kicked off/i)
    expect(screen.getByText(`${done.score!.home} – ${done.score!.away}`)).toBeInTheDocument()
  })

  it('unknown match id shows a not-found state', async () => {
    mount('/matches/nope', ok())
    expect(await screen.findByText(/Match not found/)).toBeInTheDocument()
  })
})

describe('Live Scores', () => {
  const liveDataset = (n: number): Dataset => {
    const d = { ...datasetWithToday(), mode: 'live' as const, source: 'football-data.org' as const }
    let left = n
    return {
      ...d,
      matches: d.matches.map((m) =>
        left > 0 && m.status === 'scheduled' ? (left--, { ...m, status: 'live' as const, kickoff: new Date(Date.now() - 50 * 60_000).toISOString(), score: { home: 2, away: 1 }, updatedAt: new Date().toISOString() }) : m,
      ),
    }
  }

  it('never labels demo data as live: it says so and shows no live matches', async () => {
    mount('/live', ok())
    expect(await screen.findByRole('heading', { name: 'Live Scores' })).toBeInTheDocument()
    expect(screen.getByText(/simulated demo data, which never contains live matches/i)).toBeInTheDocument()
    expect(screen.queryByText(/^LIVE/)).not.toBeInTheDocument()
  })

  it('shows live matches with score, elapsed time and an honest note about missing statistics', async () => {
    mount('/live', ok(liveDataset(2)))
    await screen.findByRole('heading', { name: 'Live Scores' })
    expect(await screen.findAllByText(/LIVE · ~\d+′|LIVE · Around half-time/)).toHaveLength(2)
    expect(screen.getAllByLabelText('Score 2 to 1', { selector: 'p' })).toHaveLength(2)
    expect(screen.getByText(/Live statistics such as shots and possession are not provided by this data source/)).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /match analysis/i })).toHaveLength(2)
  })

  it('lists recent final results with their full-time scores', async () => {
    mount('/live', ok(liveDataset(1)))
    const heading = await screen.findByRole('heading', { name: 'Recent final results' })
    expect(screen.getByText(/Full-time scores for matches the data provider reports as finished/)).toBeInTheDocument()
    const finals = within(heading.closest('section')!).getAllByRole('article')
    expect(finals.length).toBeGreaterThan(0)
    expect(finals.length).toBeLessThanOrEqual(8)
    finals.forEach((a) => expect(within(a).getByText('Full time')).toBeInTheDocument())
  })

  it('labels final results from demo data as simulated', async () => {
    mount('/live', ok())
    await screen.findByRole('heading', { name: 'Recent final results' })
    expect(screen.getByText('Simulated results from demo data.')).toBeInTheDocument()
  })

  it('refreshes scores on request through the provider', async () => {
    const user = userEvent.setup()
    const d = liveDataset(1)
    const loadLive = vi.fn(async () => ({ fetchedAt: new Date().toISOString(), matches: [] }))
    mount('/live', ok(d, { loadLive }))
    await user.click(await screen.findByRole('button', { name: /refresh scores/i }))
    await waitFor(() => expect(loadLive).toHaveBeenCalled())
  })

  it('says plainly when nothing is in play, and lists the next kickoffs', async () => {
    const d = { ...datasetWithToday(), mode: 'live' as const, source: 'football-data.org' as const }
    d.matches = d.matches.map((m) => (m.status === 'scheduled' ? { ...m, kickoff: new Date(Date.now() + 3 * 3_600_000).toISOString() } : m))
    mount('/live', ok(d))
    expect(await screen.findByText('No matches are in play right now')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /next kickoffs/i })).toBeInTheDocument()
  })

  it('surfaces matches that kicked off but are not yet reported live, instead of guessing', async () => {
    const d = { ...datasetWithToday(), mode: 'live' as const, source: 'football-data.org' as const }
    d.matches = d.matches.map((m, i) => (m.status === 'scheduled' && i % 2 === 0 ? { ...m, kickoff: new Date(Date.now() - 30 * 60_000).toISOString() } : m))
    mount('/live', ok(d))
    expect(await screen.findByRole('heading', { name: /kicked off, not yet reported live/i })).toBeInTheDocument()
  })
})

describe('navigation and scope', () => {
  it('the app has exactly two destinations: Fixtures and Live Scores', async () => {
    mount('/fixtures', ok())
    await screen.findAllByRole('article')
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent?.trim())).toEqual(['Fixtures', 'Live Scores'])
    const mobile = screen.getByRole('navigation', { name: /primary mobile/i })
    expect(within(mobile).getAllByRole('link')).toHaveLength(2)
  })

  it('removed screens redirect to Fixtures instead of dead-ending', async () => {
    for (const path of ['/dashboard', '/analysis', '/prediction-lab', '/history', '/settings']) {
      const { unmount } = mount(path, ok())
      expect(await screen.findByRole('heading', { level: 1, name: 'Fixtures' })).toBeInTheDocument()
      unmount()
    }
  })

  it('unknown addresses show a not-found page that leads back to fixtures', async () => {
    mount('/nothing-here', ok())
    expect(await screen.findByText('Page not found')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /go to fixtures/i })).toHaveAttribute('href', '/fixtures')
  })

  it('handles an empty dataset without crashing', async () => {
    const empty = { ...datasetWithToday(), matches: [] }
    mount('/fixtures', ok(empty))
    expect(await screen.findByText('No fixtures found')).toBeInTheDocument()
  })

  it('renders postponed fixtures with a clear status', async () => {
    const d = datasetWithToday()
    const first = d.matches.find((m) => m.status === 'scheduled')!
    mount('/fixtures', ok({ ...d, matches: d.matches.map((m) => (m.id === first.id ? { ...m, status: 'postponed' as const } : m)) }))
    await screen.findAllByRole('article')
    expect(screen.getByText('Postponed')).toBeInTheDocument()
  })
})

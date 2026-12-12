import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { AppProvider } from '../state/AppState'
import { ConsentProvider } from '../state/Consent'
import { Crest, isAllowedCrestUrl } from '../components/ui'
import { buildDemoDataset } from '../data/demo'
import type { DataProvider } from '../data/provider'
import { ALL_STORAGE_KEYS } from './storageKeys'
import { clearAllLocalData, exportLocalData, listLocalKeys } from '../lib/localData'
import { missingBusinessDetails } from '../config/business'

const provider: DataProvider = { mode: 'demo', load: async () => buildDemoDataset(new Date()) }

function mount(path = '/', clear = true) {
  if (clear) window.localStorage.clear()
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

const CREST = 'https://crests.football-data.org/57.png'

describe('consent banner', () => {
  it('appears on first visit with equal-weight choices and nothing pre-selected', async () => {
    mount('/legal/contact')
    const dialog = await screen.findByRole('dialog', { name: /your privacy choices/i })
    const yes = within(dialog).getByRole('button', { name: /show team crests/i })
    const no = within(dialog).getByRole('button', { name: /don't show crests/i })
    // same styling for both buttons: neither is visually promoted over the other (no dark pattern)
    expect(yes.className).toBe(no.className)
    expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0)
    expect(dialog).toHaveTextContent(/no cookies/i)
    expect(dialog).toHaveTextContent(/18 or over/i)
  })

  it('records "no" and stays off; the banner is not shown again', async () => {
    const user = userEvent.setup()
    mount('/legal/contact')
    await user.click(await screen.findByRole('button', { name: /don't show crests/i }))
    expect(screen.queryByRole('dialog', { name: /your privacy choices/i })).not.toBeInTheDocument()
    const stored = JSON.parse(window.localStorage.getItem('mp.consent')!)
    expect(stored).toMatchObject({ externalImages: false })
    expect(typeof stored.decidedAt).toBe('string')
  })

  it('can be reopened from the footer and withdrawn as easily as it was given', async () => {
    const user = userEvent.setup()
    mount('/legal/contact')
    await user.click(await screen.findByRole('button', { name: /show team crests/i }))
    expect(JSON.parse(window.localStorage.getItem('mp.consent')!).externalImages).toBe(true)
    await user.click(screen.getByRole('button', { name: /privacy choices/i }))
    await user.click(await screen.findByRole('button', { name: /don't show crests/i }))
    expect(JSON.parse(window.localStorage.getItem('mp.consent')!).externalImages).toBe(false)
  })

  it('asks again when the stored policy version is out of date', async () => {
    window.localStorage.setItem('mp.consent', JSON.stringify({ version: 0, decidedAt: '2020-01-01T00:00:00Z', externalImages: true }))
    mount('/legal/contact', false)
    expect(await screen.findByRole('dialog', { name: /your privacy choices/i })).toBeInTheDocument()
  })
})

describe('third-party images', () => {
  it('only ever allows the provider\'s own https image host', () => {
    expect(isAllowedCrestUrl(CREST)).toBe(true)
    expect(isAllowedCrestUrl('http://crests.football-data.org/57.png')).toBe(false)
    expect(isAllowedCrestUrl('https://evil.example/57.png')).toBe(false)
    expect(isAllowedCrestUrl('https://crests.football-data.org.evil.example/x.png')).toBe(false)
    expect(isAllowedCrestUrl('javascript:alert(1)')).toBe(false)
    expect(isAllowedCrestUrl(undefined)).toBe(false)
  })

  it('does not load any image without consent (initials are shown instead)', () => {
    window.localStorage.clear()
    const { container } = render(
      <ConsentProvider>
        <Crest name="Alpha City" shortName="ALC" url={CREST} />
      </ConsentProvider>,
    )
    expect(container.querySelector('img')).toBeNull()
    expect(container).toHaveTextContent('ALC')
  })

  it('loads the crest with no referrer only after the visitor opts in', async () => {
    window.localStorage.setItem('mp.consent', JSON.stringify({ version: 1, decidedAt: '2026-10-16T00:00:00Z', externalImages: true }))
    const { container } = render(
      <ConsentProvider>
        <Crest name="Alpha City" url={CREST} />
        <Crest name="Evil" url="https://evil.example/x.png" />
      </ConsentProvider>,
    )
    const imgs = container.querySelectorAll('img')
    expect(imgs).toHaveLength(1)
    expect(imgs[0]).toHaveAttribute('src', CREST)
    expect(imgs[0]).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(imgs[0]).toHaveAttribute('alt', '')
  })
})

describe('legal pages', () => {
  const pages: [string, RegExp][] = [
    ['/legal/privacy', /Privacy Policy/],
    ['/legal/terms', /Terms of Service/],
    ['/legal/refunds', /Refund Policy/],
    ['/legal/cookies', /Cookie Policy/],
    ['/legal/third-parties', /Third-party services/],
    ['/legal/accessibility', /Accessibility statement/],
    ['/legal/contact', /Contact & business details/],
  ]

  it.each(pages)('%s renders with a heading and the last-updated date', async (path, title) => {
    mount(path)
    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument()
    expect(screen.getByText(/Last updated:/)).toBeInTheDocument()
  })

  it('every page links to all legal pages in the footer', async () => {
    mount('/fixtures')
    const nav = await screen.findByRole('navigation', { name: /legal and information/i })
    for (const label of [/privacy policy/i, /terms of service/i, /refund policy/i, /cookie policy/i, /third-party/i, /accessibility/i, /contact/i, /privacy choices/i]) {
      expect(within(nav).getByText(label)).toBeInTheDocument()
    }
  })

  it('does not fake business details: blank fields are shown as "Not provided" with a visible notice', async () => {
    expect(missingBusinessDetails().length).toBeGreaterThan(0) // no env vars are set in tests
    mount('/legal/contact')
    await screen.findByRole('heading', { level: 1, name: /Contact/ })
    expect(screen.getAllByText('Not provided').length).toBeGreaterThan(0)
    expect(screen.getByText(/has not yet published all of its business details/i)).toBeInTheDocument()
  })

  it('states honestly that there are no payments, cookies, analytics or emails', async () => {
    mount('/legal/privacy')
    await screen.findByRole('heading', { level: 1, name: /Privacy Policy/ })
    const text = document.body.textContent ?? ''
    expect(text).toMatch(/No cookies\. No analytics\. No advertising/)
    expect(text).toMatch(/We do not send emails/)
    expect(text).toMatch(/aged\s*18 or over/)
  })

  it('refund policy makes no promise it cannot keep', async () => {
    mount('/legal/refunds')
    await screen.findByRole('heading', { level: 1, name: /Refund Policy/ })
    expect(document.body.textContent).toMatch(/nothing to refund/i)
  })
})

describe('data deletion and export', () => {
  it('lists every key the code stores, so the Cookie Policy is complete', () => {
    const files = import.meta.glob('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const used = new Set<string>()
    for (const [path, src] of Object.entries(files)) {
      if (/\.test\.|legal\/storageKeys/.test(path)) continue
      for (const m of src.matchAll(/['"`](mp\.[A-Za-z]+)['"`]/g)) used.add(m[1])
    }
    expect(used.size).toBeGreaterThanOrEqual(5)
    const missing = [...used].filter((k) => !ALL_STORAGE_KEYS.includes(k))
    expect(missing).toEqual([])
    const unused = ALL_STORAGE_KEYS.filter((k) => !used.has(k))
    expect(unused).toEqual([]) // no stale entries either
  })

  it('exports and erases every mp.* key, and nothing else', () => {
    window.localStorage.clear()
    window.localStorage.setItem('mp.compare', JSON.stringify(['m1', 'm2']))
    window.localStorage.setItem('mp.consent', JSON.stringify({ version: 1 }))
    window.localStorage.setItem('someone-elses-key', 'keep me')
    expect(listLocalKeys()).toEqual(['mp.compare', 'mp.consent'])
    const dump = exportLocalData(new Date('2026-10-16T00:00:00Z'))
    expect(dump.data['mp.compare']).toEqual(['m1', 'm2'])
    expect(dump.exportedAt).toBe('2026-10-16T00:00:00.000Z')
    expect(clearAllLocalData()).toBe(2)
    expect(window.localStorage.getItem('mp.compare')).toBeNull()
    expect(window.localStorage.getItem('someone-elses-key')).toBe('keep me')
  })

  it('"Delete my data" asks first, then removes everything and says so', async () => {
    const user = userEvent.setup()
    mount('/legal/privacy')
    await user.click(await screen.findByRole('button', { name: /don't show crests/i })) // creates mp.consent
    window.localStorage.setItem('mp.fixQuery', JSON.stringify('alpha')) // something the visitor's filters would have saved
    expect(listLocalKeys()).toEqual(['mp.consent', 'mp.fixQuery'])
    await user.click(screen.getByRole('button', { name: /delete my data/i }))
    expect(listLocalKeys()).toEqual(['mp.consent', 'mp.fixQuery']) // not yet: needs confirmation
    await user.click(screen.getByRole('button', { name: /yes, delete everything now/i }))
    expect(listLocalKeys()).toEqual([])
    expect(await screen.findByText(/Deleted \d+ stored item/)).toBeInTheDocument()
  })
})

import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../../App'
import { AppProvider } from '../../state/AppState'
import { ConsentProvider } from '../../state/Consent'
import { BrandLogo, type LogoVariant } from '../../components/BrandLogo'
import { buildDemoDataset } from '../../data/demo'
import type { DataProvider } from '../../data/provider'

function mount(path = '/', load = vi.fn(async () => buildDemoDataset(new Date()))) {
  window.localStorage.clear()
  const provider: DataProvider = { mode: 'demo', load }
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <ConsentProvider>
        <AppProvider provider={provider}>
          <App />
        </AppProvider>
      </ConsentProvider>
    </MemoryRouter>,
  )
  return { ...utils, load }
}

/** width/height straight from a PNG's IHDR chunk, so we can prove the logo is never distorted */
function pngSize(rel: string): { w: number; h: number } {
  const buf = readFileSync(resolve(process.cwd(), rel))
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
}

describe('landing page', () => {
  it('has the headline, a short description and one clear button to the fixtures', async () => {
    mount('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Understand Every Match.' })).toBeInTheDocument()
    expect(screen.getByText(/turns football fixtures into clear match analysis/i)).toBeInTheDocument()
    const buttons = screen.getAllByRole('link', { name: 'Explore Fixtures' })
    expect(buttons.length).toBeGreaterThan(0)
    buttons.forEach((b) => expect(b).toHaveAttribute('href', '/fixtures'))
  })

  it('previews the real app (fixture rows and analysis facts) and labels it as simulated', async () => {
    mount('/')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText(/Simulated example: fictional teams and results/)).toBeInTheDocument()
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0) // the same fixture row the app uses
    expect(screen.getByText('Goals scored')).toBeInTheDocument()
    expect(screen.getByText('Goals conceded')).toBeInTheDocument()
  })

  it('explains the four capabilities and the analysis process concisely, on a short page', async () => {
    mount('/')
    await screen.findByRole('heading', { level: 1 })
    for (const t of ['Fixtures and selection', 'Match analysis', 'Odds and estimates', 'Live scores']) expect(screen.getByRole('heading', { level: 3, name: t })).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'How the analysis works' })).toBeInTheDocument()
    const steps = within(screen.getByRole('heading', { level: 2, name: 'How the analysis works' }).closest('section')!).getAllByRole('listitem')
    expect(steps).toHaveLength(3)
    expect(document.querySelectorAll('main section').length).toBeLessThanOrEqual(3) // hero + capabilities + process
  })

  it('has no betting promotion, reviews, ratings, user counts or accuracy and profit claims', async () => {
    mount('/')
    await screen.findByRole('heading', { level: 1 })
    const text = document.body.textContent ?? ''
    expect(text).not.toMatch(/betting slip|place a bet|bet now|testimonial|★|trusted by|#1|\d+\s*(k|m)?\+?\s*(users|customers|fans)|guaranteed|sure (win|tip)|\d+\s*%\s*(accura|win rate|success)|accurate|profit|beat the (market|bookmaker)|edge over|value bet|winning tips?/i)
    expect(text).toMatch(/Statistics, not betting tips/)
    expect(text).toMatch(/not predictions, not tips and not betting advice/)
  })

  it('shows its model estimate preview as a labelled estimate on simulated data, never as a prediction', async () => {
    mount('/')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getByText('Independent model estimate (not a prediction)')).toBeInTheDocument()
    expect(screen.getByText(/Simulated example: fictional teams and results/)).toBeInTheDocument()
    expect(screen.getByText(/The teams and results shown here are simulated/)).toBeInTheDocument()
  })

  it('has no Sign In link, because the app has no accounts (no dead controls)', async () => {
    mount('/')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText(/sign in|log in/i)).not.toBeInTheDocument()
  })

  it('does not load football data for visitors who only read the landing page', async () => {
    const { load } = mount('/')
    await screen.findByRole('heading', { level: 1 })
    await new Promise((r) => setTimeout(r, 50))
    expect(load).not.toHaveBeenCalled()
  })

  it('loads data once someone enters the app', async () => {
    const user = userEvent.setup()
    const { load } = mount('/')
    await user.click((await screen.findAllByRole('link', { name: 'Explore Fixtures' }))[0])
    expect(await screen.findByRole('heading', { level: 1, name: 'Fixtures' })).toBeInTheDocument()
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('has the legal footer and the consent banner', async () => {
    mount('/')
    expect(await screen.findByRole('dialog', { name: /your privacy choices/i })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation', { name: /legal and information/i })).getByText(/privacy policy/i)).toBeInTheDocument()
  })
})

describe('brand assets', () => {
  const variants: [LogoVariant, string][] = [
    ['dark', 'public/brand/logo-dark.png'],
    ['light', 'public/brand/logo-light.png'],
    ['mark', 'public/brand/logo-mark.png'],
  ]

  it.each(variants)('the supplied "%s" logo file exists in the project', (_v, file) => {
    expect(existsSync(resolve(process.cwd(), file))).toBe(true)
  })

  it.each(variants)('"%s" is rendered at the file\'s own aspect ratio (never stretched)', (variant, file) => {
    const { w, h } = pngSize(file)
    const { container } = render(<BrandLogo variant={variant} height={100} />)
    const img = container.querySelector('img')!
    const rw = Number(img.getAttribute('width'))
    const rh = Number(img.getAttribute('height'))
    expect(Math.abs(rw / rh - w / h) / (w / h)).toBeLessThan(0.01)
    expect(img).toHaveAttribute('alt', 'MatchPulse AI')
  })

  it('the landing page and the app both show the supplied logo', async () => {
    mount('/')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.getAllByAltText('MatchPulse AI')[0].getAttribute('src')).toMatch(/^\/brand\/logo-(dark|light|mark)\.png$/)
    render(
      <MemoryRouter initialEntries={['/fixtures']}>
        <ConsentProvider>
          <AppProvider provider={{ mode: 'demo', load: async () => buildDemoDataset(new Date()) }}>
            <App />
          </AppProvider>
        </ConsentProvider>
      </MemoryRouter>,
    )
    await screen.findAllByRole('link', { name: /home page/i })
  })

  it('keeps the supplied originals for reference', () => {
    expect(existsSync(resolve(process.cwd(), 'docs/design/reference-ui.webp'))).toBe(true)
    expect(existsSync(resolve(process.cwd(), 'docs/design/logo-sheet.webp'))).toBe(true)
  })
})

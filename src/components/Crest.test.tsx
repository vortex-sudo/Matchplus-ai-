import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Crest } from './ui'
import { ConsentProvider } from '../state/Consent'

// Regression: crossOrigin="anonymous" made the browser require a CORS header that football-data.org's crest host
// does not send, so every crest was blocked. Crests are plain images and must load without CORS.
describe('team crests', () => {
  it('loads a crest from the provider host without requesting CORS, so the browser does not block it', () => {
    window.localStorage.clear()
    window.localStorage.setItem('mp.consent', JSON.stringify({ version: 1, decidedAt: new Date().toISOString(), externalImages: true }))
    render(
      <ConsentProvider>
        <Crest name="Arsenal FC" url="https://crests.football-data.org/57.png" />
      </ConsentProvider>,
    )
    const img = document.querySelector('img') as HTMLImageElement
    expect(img).not.toBeNull()
    expect(img.getAttribute('src')).toBe('https://crests.football-data.org/57.png')
    expect(img).not.toHaveAttribute('crossorigin')
    expect(screen.queryByText('AFC')).not.toBeInTheDocument()
  })
})

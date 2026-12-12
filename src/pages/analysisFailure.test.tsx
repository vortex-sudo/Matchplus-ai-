import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { App } from '../App'
import { AppProvider } from '../state/AppState'
import { ConsentProvider } from '../state/Consent'
import { datasetWithFixtures } from '../test/fixtures'

// Everything is the real implementation except one call that we make fail, to prove a failed service is never reported as success.
const real = vi.hoisted(() => ({ fail: false }))
vi.mock('@/lib/analysisRun', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/analysisRun')>()
  return {
    ...actual,
    analyseFixtures: (...args: Parameters<typeof actual.analyseFixtures>) => {
      if (real.fail) throw new Error('forecast service unavailable')
      return actual.analyseFixtures(...args)
    },
  }
})

function mountFixtures() {
  window.localStorage.clear()
  const ds = datasetWithFixtures(6, 3, 1)
  return render(
    <MemoryRouter initialEntries={['/fixtures']}>
      <ConsentProvider>
        <AppProvider provider={{ mode: 'demo', load: async () => ds }}>
          <App />
        </AppProvider>
      </ConsentProvider>
    </MemoryRouter>,
  )
}

describe('when the analysis fails', () => {
  it('says so, shows no results, saves nothing, and recovers on the next try', async () => {
    const user = userEvent.setup()
    mountFixtures()
    await user.selectOptions(await screen.findByLabelText('Show'), 'month')
    await screen.findAllByRole('article')
    await user.click(screen.getByRole('button', { name: '5 fixtures' }))

    real.fail = true
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/The analysis could not be completed \(forecast service unavailable\)\. No results are shown/)
    expect(screen.queryByRole('region', { name: 'Analysis results' })).not.toBeInTheDocument()
    expect(screen.queryByText(/forecasts? saved/)).not.toBeInTheDocument()
    expect(JSON.parse(window.localStorage.getItem('mp.forecasts') ?? '[]')).toEqual([])
    expect(screen.getByRole('button', { name: 'Analyse Selected Fixtures' })).toBeEnabled()

    real.fail = false
    await user.click(screen.getByRole('button', { name: 'Analyse Selected Fixtures' }))
    expect(await screen.findByRole('region', { name: 'Analysis results' })).toBeInTheDocument()
    expect(screen.queryByText(/could not be completed/)).not.toBeInTheDocument()
  }, 20_000)
})

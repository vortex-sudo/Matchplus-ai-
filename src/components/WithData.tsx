import type { ReactNode } from 'react'
import type { Dataset } from '@/domain/types'
import { useApp } from '@/state/AppState'
import { Button, ErrorState, Loading } from './ui'

/** Renders children only with a validated dataset; otherwise honest loading / error states. */
export function WithData({ children }: { children: (d: Dataset) => ReactNode }) {
  const { dataset, status, error, refresh, setForcedDemo } = useApp()
  if (status === 'loading' && !dataset) return <Loading label="Loading football data…" />
  if (status === 'error' || !dataset) {
    const hint =
      error?.kind === 'rate_limited'
        ? 'The provider is limiting requests. Wait a moment, then retry.'
        : error?.kind === 'not_configured'
          ? 'The server is missing the football data API key. Set FOOTBALL_DATA_API_KEY as an Edge Function secret.'
          : error?.kind === 'invalid_response'
            ? 'The response did not pass validation, so nothing was shown.'
            : 'Check your connection and try again.'
    return (
      <ErrorState title="Could not load football data" body={`${error?.message ?? 'Unknown error.'} ${hint}`} onRetry={refresh}>
        <Button onClick={() => setForcedDemo(true)}>Use simulated demo data instead</Button>
      </ErrorState>
    )
  }
  return <>{children(dataset)}</>
}

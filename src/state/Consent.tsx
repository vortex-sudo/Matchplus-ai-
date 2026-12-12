import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { usePersistentState } from '@/lib/usePersistentState'

/** Bump when the optional categories change, so people are asked again. */
export const CONSENT_VERSION = 1

interface StoredConsent {
  version: number
  decidedAt: string
  /** Optional: load team crest images directly from football-data.org's image host (shares the visitor's IP address with it). */
  externalImages: boolean
}

interface ConsentApi {
  /** true only if the visitor opted in. Default is false: nothing optional happens before a choice. */
  externalImages: boolean
  /** a valid choice (either way) has been recorded for the current version */
  decided: boolean
  bannerOpen: boolean
  decidedAt: string | null
  acceptOptional: () => void
  rejectOptional: () => void
  setExternalImages: (v: boolean) => void
  openChoices: () => void
  closeChoices: () => void
}

const NOOP = () => {}
/** Default outside a provider (e.g. isolated component tests): nothing optional is enabled. */
const Ctx = createContext<ConsentApi>({
  externalImages: false,
  decided: true,
  bannerOpen: false,
  decidedAt: null,
  acceptOptional: NOOP,
  rejectOptional: NOOP,
  setExternalImages: NOOP,
  openChoices: NOOP,
  closeChoices: NOOP,
})

export const useConsent = () => useContext(Ctx)

export function ConsentProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = usePersistentState<StoredConsent | null>('mp.consent', null)
  const [reopened, setReopened] = useState(false)
  const valid = stored !== null && stored.version === CONSENT_VERSION

  const record = useCallback(
    (externalImages: boolean) => {
      setStored({ version: CONSENT_VERSION, decidedAt: new Date().toISOString(), externalImages })
      setReopened(false)
    },
    [setStored],
  )

  const value = useMemo<ConsentApi>(
    () => ({
      externalImages: valid ? stored!.externalImages : false,
      decided: valid,
      bannerOpen: !valid || reopened,
      decidedAt: valid ? stored!.decidedAt : null,
      acceptOptional: () => record(true),
      rejectOptional: () => record(false),
      setExternalImages: (v) => record(v),
      openChoices: () => setReopened(true),
      closeChoices: () => setReopened(false),
    }),
    [valid, stored, reopened, record],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/**
 * Everything MatchPulse AI keeps in the visitor's browser (localStorage). We set no cookies.
 * The Cookie Policy page is generated from this list, and a test fails if the code uses a key that is not listed here.
 */
export interface StorageEntry {
  keys: string[]
  what: string
  purpose: string
  category: 'Strictly necessary / requested by you' | 'Preference you chose'
}

export const STORAGE_ENTRIES: StorageEntry[] = [
  {
    keys: ['mp.consent'],
    what: 'Your privacy choice (whether team crests are allowed), the date you chose and the policy version.',
    purpose: 'To remember your choice so we do not ask again, and to prove what you chose.',
    category: 'Strictly necessary / requested by you',
  },
  {
    keys: ['mp.forcedDemo'],
    what: 'Whether you chose to use simulated demo data.',
    purpose: 'To remember that choice.',
    category: 'Preference you chose',
  },
  {
    keys: ['mp.compare', 'mp.target'],
    what: 'The fixtures you selected for analysis, and the number of fixtures you set as your target (5, 10, 20, 40 or your own number).',
    purpose: 'To keep your selection and target when you open a match and come back to the Fixtures page.',
    category: 'Preference you chose',
  },
  {
    keys: ['mp.forecasts'],
    what: 'Model estimates saved on this device before kickoff (match, estimate, model version, data timestamp) and, once a verified result exists, how the estimate compared with it.',
    purpose: 'To show a model track record that is honest about what was estimated before each match. It never leaves your browser.',
    category: 'Preference you chose',
  },
  {
    keys: ['mp.fixSpan', 'mp.fixComp', 'mp.fixQuery'],
    what: 'Your last choices on the Fixtures page: one day or seven days, competition, and search text.',
    purpose: 'To restore your view when you come back.',
    category: 'Preference you chose',
  },
]

export const ALL_STORAGE_KEYS = STORAGE_ENTRIES.flatMap((e) => e.keys)

# MatchPulse AI

A focused football fixtures and analysis app: browse fixtures, select a batch of them, and see recent form, head-to-head,
market odds (when your data plan supplies them) and an independent statistical estimate side by side, with optional live
scores. For information only: it gives no betting advice and makes no accuracy or profit claims.

## The product (four screens)

| Screen | Route | What it does |
| --- | --- | --- |
| Landing | `/` | "Understand Every Match.", a short description, an "Explore Fixtures" button, a preview built from the real app components (on clearly labelled simulated data, including a real model estimate), four capability blurbs and a three-step explanation of how the analysis works. Loads no football data. |
| Fixtures | `/fixtures` | Today's fixtures with previous/next day, "Next 7 Days" and "Next 30 days", a competition filter and team search. Each row shows teams, recent form, kickoff, status and (if supplied) market odds, with a link to its analysis. It also hosts the **analysis workspace** (below) and the model track record. |
| Match analysis | `/matches/:id` | Overview, recent results, home/away form, goals scored and conceded, head-to-head, team statistics (only what the source provides), market odds with the implied-probability maths, the independent model estimate with its inputs and limits, and a data-freshness / missing-information section. |
| Live scores | `/live` | Matches in play (score, status, estimated minute), recent verified final results, and honest empty/demo states. |

Plus `/legal/*` (privacy, terms, cookies, refunds, accessibility, third parties, contact). Earlier dashboards, prediction
lab, history and settings screens were removed (old links redirect to Fixtures).

### The analysis workspace (on `/fixtures`)

* **Target** of 5, 10, 20 or 40 fixtures, or a **custom number** (whole number, 1 to 100, validated with a message).
* Live counters: **Target / Selected / Eligible / Remaining**. They are derived from the real fixtures in view on every render.
* **Eligible** means a real fixture in the chosen date range and filters that is not postponed or cancelled. Choosing a target selects upcoming fixtures first.
* **Never fabricates fixtures.** If you ask for 40 and only 23 are eligible you get exactly 23 and a plain-English explanation; the counters show the shortfall.
* Select and deselect by tick box, remove from the selected list, clear all, sort the selection by kickoff. Duplicates are impossible and the target is never exceeded. The selection and target are remembered in your browser.
* **Analyse Selected Fixtures** runs the real calculations for each fixture and shows a results table (sortable): model estimate, market-implied probabilities when odds exist, the largest gap, data completeness and per-fixture notes. If the analysis fails it says so and shows nothing.

### How the numbers work

* **Implied probability** from decimal odds `O` is `P = 1 / O` (as a percentage, `100 / O`). The three outcomes of a match add up to *more* than 100%; the excess is the bookmaker's **margin**. The margin-adjusted figures rescale them to 100% (proportional method, one common convention, not "the truth").
* **Model estimate.** A baseline Poisson goals model (`src/engine/model.ts`): time-weighted team attack/defence strengths shrunk toward the league average, home advantage, a small Dixon-Coles low-score correction. Home/draw/away probabilities sum to 100%. It uses only results that kicked off **strictly before** the match (no hindsight), refuses with a reason when a competition has fewer than 20 completed matches or a team fewer than 3, and records its version and the data timestamp. It ignores injuries, line-ups and xG, and says so.
* **Comparison.** Model minus market is shown in percentage points. A gap only shows two different estimates disagreeing; it is not presented as an opportunity, a tip or a likely profit.
* **Track record.** Estimates for upcoming matches are saved in your browser *before* kickoff, never replaced, and evaluated once against a verified final score (Brier score, log loss, accuracy with a Wilson interval, calibration). Results are always shown with `n` and the period. A separate **backtest** (re-running the model on finished matches with pre-kickoff data only) is labelled as a diagnostic and never mixed with the saved record. Nothing is advertised as accurate.

### Rules the app follows

* **Nothing invented.** Missing statistics (shots, possession, xG) are declared missing. Odds are never made up or filled in: no odds means "no odds", with the reason.
* **Never fabricate fixtures** to reach a target (see above).
* **Never label simulated data as live.** Demo data contains no live matches and no odds, and every demo screen says so.
* **Head-to-head is counted from the meetings themselves**; the provider's own totals were seen disagreeing with its meeting list, so they are ignored.
* The match minute is estimated from kickoff time when the provider doesn't give one, and is always shown with a "~".

## Run it

```bash
npm install
npm run dev        # http://localhost:5173  (demo data until a provider is configured)
npm test           # unit, UI, accessibility and contrast tests
npm run build      # typecheck + production build
```

On Windows PowerShell, if `npm` is blocked by the execution policy, use `npm.cmd`.

## Connect real football data

The API key stays on the server and is never sent to the browser.

**Local (quickest).** Create `.env.local` (git-ignored):

```
FOOTBALL_DATA_API_KEY=your-football-data.org-token
VITE_SUPABASE_URL=/
VITE_SUPABASE_ANON_KEY=local-dev-proxy
```

`npm run dev` then serves `/functions/v1/football-data` through the Vite dev server using the same code as production.

**Deployed (Vercel).** `vercel.json` rewrites `/functions/v1/football-data` to the serverless function in `api/football-data.ts`.

```bash
npx vercel login
npx vercel env add FOOTBALL_DATA_API_KEY production   # mark it sensitive
npx vercel --prod
```

The function has three modes, all sharing `supabase/functions/_shared/footballData.ts`:

| Request | Provider calls | Cache |
| --- | --- | --- |
| `/functions/v1/football-data` | 1 per competition (5 by default) | 10 min |
| `…?live=1` (scores, once a minute while a match is on) | 1 | 30 s |
| `…?h2h=<match id>` (head-to-head for one match) | 1 | 1 h |

football-data.org's free plan allows about 10 requests a minute and covers about 12 competitions (this app asks for PL, PD,
SA, BL1, FL1 by default; change with `FOOTBALL_DATA_COMPETITIONS`). It does not provide per-match statistics, and live
scores on it can lag. A Supabase Edge Function version of the same endpoint exists in `supabase/functions/football-data`
(optional, untested here).

### Market odds

Odds come only from the provider; the app has no other odds source and invents none.

* football-data.org sells odds as a **separate paid add-on** (the "Odds package"). On a plan without it, the provider returns a message instead of prices. The app detects that, shows "not included in the current data plan" and compares nothing.
* When the package is active, the function reads decimal 1X2 prices (`odds.homeWin`, `odds.draw`, `odds.awayWin`), keeps only numbers greater than 1, and attaches the source and the time **we retrieved** them. The provider gives no timestamp of its own, so none is claimed, and the UI says so.
* **Not verified against a real odds payload.** The field names follow the provider's documentation and are covered by unit tests with mocked responses, but nobody has run them against an odds-enabled account. If you buy the add-on, check one real response first.
* Old odds, odds for a match that has started, and a missing provider timestamp each produce a visible warning next to the comparison.

## Where things are

```
src/pages/        Landing, Fixtures, MatchAnalysis, LiveScores, legal/*
src/components/   AnalysisWorkspace, AnalysisResults, MarketAndModel, TrackRecord, FixtureRow, Layout, ui.tsx ...
src/lib/          useSelection.ts (targets, counters, fill rules), analysisRun.ts (run + sort), matchFacts.ts
src/engine/       model.ts + poisson.ts (estimate), odds.ts (implied probability, margin), evaluation.ts + history.ts (track record), form.ts, live.ts
src/data/         provider adapter, schemas (Zod validation), demo dataset
api/ + supabase/  server-side data function (key stays server-side)
public/brand/     the supplied MatchPulse AI logo variants
docs/             DESIGN.md (tokens, logo, reference), COMPLIANCE.md, design/ (supplied originals)
```

## Known limitations

* No odds on the current provider plan (see above), so the market comparison is built and tested but not yet exercised on real prices.
* The model is a baseline. It uses goals only (no xG, injuries, line-ups or suspensions), and the free plan's history is limited to the competitions and seasons it returns. It is not shown to be more accurate than the market, and the track record needs many evaluated matches before it means anything.
* No per-match statistics (shots, possession, xG) from the free provider plan, and head-to-head is limited to what it returns (10 meetings).
* Live scores can lag the real match on the free plan; the minute is estimated.
* Only the competitions your provider key covers appear. Nigerian domestic leagues are not on the free plan.
* Saved forecasts live in the visitor's browser only (no account, no server copy), so clearing site data clears the record.
* Legal pages are drafts until you add business details and have them reviewed (see `docs/COMPLIANCE.md`). Using football-data.org data publicly may need a licence that suits your use; check their terms.
* The Supabase function and its SQL migration are optional and not used by the app today.

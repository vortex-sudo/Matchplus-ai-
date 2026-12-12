# MatchPulse AI: design source of truth

## Supplied assets (kept in the repo, never altered)

| File | What it is |
| --- | --- |
| `docs/design/reference-ui.webp` | Your multi-screen UI reference. Each screen is the spec for the matching route. |
| `docs/design/logo-sheet.webp` | Your logo sheet (5 variants on one canvas). |

The individual logos in `public/brand/` were **cut out of the sheet** (cropped; flat background keyed to transparent;
no redrawing, recolouring or resizing of the artwork):

| File | Variant | Use |
| --- | --- | --- |
| `logo-dark.png` (609x146) | green mark + white wordmark | any dark surface: app sidebar, mobile header, landing nav |
| `logo-light.png` (637x146) | green mark + navy wordmark | light surfaces (none today; available) |
| `logo-light-large.png` (1307x260) | large colour lockup | large light-background uses |
| `logo-mark.png` (217x215), `icon-192/512.png`, `favicon-32.png`, `apple-touch-icon.png` | app-icon plate | favicon, touch icon |

`src/components/BrandLogo.tsx` is the only place the logo is rendered. It sets a height and lets width follow the
file's own ratio; `landing.test.tsx` reads each PNG's real dimensions and fails if the rendered ratio drifts.

## Colour tokens

Defined once in `src/index.css` (`@theme`), mirrored for charts in `src/lib/theme.ts`; tests fail if they diverge or if
any component hard-codes a hex colour.

| Token | Value | Notes |
| --- | --- | --- |
| `bg` | `#07111F` | page |
| `surface` | `#0B1728` | cards, sidebar |
| `surface-2` | `#101F33` | elevated |
| `line` | `#223249` | decorative borders |
| `ink` | `#FFFFFF` | primary text |
| `muted` | `#94A3B8` | secondary text |
| `brand` | `#24E58B` | primary green (matches the logo) |
| `cyan` | `#00B8E8` | secondary accent |
| `control` | `#64748B` | borders of inputs/buttons (3:1+, WCAG 1.4.11) |
| `warn`, `bad`, `bad-solid` | `#F59E0B`, `#F87171`, `#DC2626` | status colours, all contrast-tested |

### Why these values (evidence)

The reference's printed palette labels are blurry and disagree with its own rendering (for example the printed
"Surface #1A1F26" renders as about `#0E1D2F`). So the actual pixels of the reference screens were sampled instead:
page background about `#020B13`-`#040D19`, cards about `#081626`-`#091626`, primary button gradient
`#5EEF7E` to `#18E377`. That matches the suggested token set (midnight navy surfaces, minty green) and the logo green
(sampled about `#12DF6F`), so the suggested tokens were adopted. The page background is slightly lighter than the
reference's near-black to keep the 3:1 control/graphic contrast achievable.

## Deliberate differences from the reference (honesty over mock-up)

* No "John Doe / Free Plan": there are no accounts or plans. The user card says "Guest / Local profile".
* No notification bell: nothing sends notifications.
* "Confidence" columns are "Data completeness" plus a data-quality badge: no invented confidence percentages.
* Team crests are initials unless the visitor opts in (privacy), and real crests only come from the provider's host.
* Venue and Shots on Target show "Not provided" / "n/a" because the data source does not supply them.
* Headline numbers in the reference (66.7% accuracy, 48 forecasts) are placeholders. The app computes real ones from saved forecasts, always with the sample size and period, and shows nothing until there is data.

## Routes

`/` public landing page (own chrome, loads no football data) · `/fixtures` · `/matches/:id` · `/live` · `/legal/*`.
The analysis workspace and the model track record live on `/fixtures` (no fifth screen). Retired screens (`/dashboard`, `/analysis`, `/prediction-lab`, `/history`, `/settings`) redirect to `/fixtures`.
There is no sign-in, so there is no Sign In link.

## Landing-page motion

Pure CSS (`src/index.css`, `mp-*` classes), no animation library. Sequence: logo fades/settles (0 ms) -> headline words reveal one by one (250-490 ms) -> description (700) -> button (850) ->
trust line (950) -> app preview rises (1100), its fixture rows fade in one after another (1300+), its goal bars grow
(1700+) and its model-estimate bar fills (after the goal bars) -> a slow background drift runs continuously. With `prefers-reduced-motion` all durations collapse and
everything simply shows in its final state. The preview is made of the app's real components on the simulated demo
dataset and is labelled "Simulated example".

## Assumptions (the brief was cut off)

The original landing brief was cut off mid-sentence. The scope was later narrowed to a short landing page: logo,
"Understand Every Match.", a one-line description, an "Explore Fixtures" button, a preview of the real app, four capability
blurbs, and the legal footer.

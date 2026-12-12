# Compliance and accessibility: what is done, what is not, and what only the owner can do

> **Scope note (later change).** The product has four screens: Landing, Fixtures (with the analysis workspace), Match Analysis and
> Live Scores. Accounts, settings, display name, favourites and server-side history were removed. The browser stores only
> your privacy choice, the demo-data switch, your selected fixtures and target number, your last Fixtures filters, and the
> model estimates you saved before kickoff with their later comparison to verified results (see `src/legal/storageKeys.ts`, which
> a test keeps in sync with the code). All of it stays in the visitor's browser; none of it is sent to a server.
> Odds and model estimates are information only: the Terms say they are not predictions, tips or advice, and the app never
> claims accuracy without the sample size and period.

This is an engineering record, **not legal advice**. The legal texts describe how the service works today; have a
qualified lawyer (ideally one familiar with the Nigeria Data Protection Act 2023, and with the laws of wherever you
have users) review them before relying on them. Set `VITE_LEGAL_REVIEWED=true` only after that review.

## Request-by-request status

| Request | Status | Notes |
| --- | --- | --- |
| Privacy Policy | Done (draft) | `/legal/privacy`. Table of data, purpose, location and basis; rights; age; security. |
| Terms of Service | Done (draft) | `/legal/terms`. Not-betting-advice, 18+, no guarantees, acceptable use, licences, liability. |
| Refund Policy | Done (honest) | `/legal/refunds`. The service is free, so it says there is nothing to refund and what will happen if that changes. |
| Cookie Policy | Done | `/legal/cookies`. We set **no cookies**. The page is generated from `src/legal/storageKeys.ts`; a test fails if code uses a storage key not listed. |
| Cookie consent banner | Done | One optional category (third-party crest images). Equal-weight buttons, nothing pre-selected, reopen from footer, versioned, withdrawable. |
| Form consent | Done / n/a | The app has no forms that send data. The only text field (display name) is optional, stored on-device, with an inline notice. No pre-ticked consents. |
| No unnecessary data | Done | No accounts, analytics, cookies or server-side personal data. Unused Supabase SDK removed. |
| All third-party SDKs | Done | `/legal/third-parties` lists services (Vercel, football-data.org) and, generated from `node_modules`, every direct dependency with its licence. No analytics, ads, social, chat, payment, map or font SDKs. |
| Remove dark patterns | Audited | Equal consent buttons; no countdowns, scarcity, confirm-shaming, pre-selected options or hidden unsubscribe. Deleting data asks once for confirmation, with a clear Cancel. |
| Remove hidden fees | n/a / stated | There are no fees. Terms and footer say so plainly. |
| Remove fake reviews | n/a | There are no reviews or testimonials in the product. |
| Remove unsupported claims | Done | Removed "reliable estimate"; description rewritten; every number is computed from data; UI states uncertainty and sample size. |
| Accessibility | Done (automated) + gaps | WCAG 2.2 AA target. See below. No independent audit yet. |
| "All stacks" | Interpreted | Interpreted as disclosing the whole technology stack and its licences (third-parties page) and hardening the delivery stack (security headers + CSP in `vercel.json`). Tell me if you meant something else. |
| Colour contrast | Done + tested | Failures fixed (red text, loss pill, control borders). `src/a11y/contrast.test.ts` computes ratios from the real CSS tokens. |
| Keyboard navigation | Done + tested | Skip link, focus on route change, arrow-key tabs, Escape on help tips, visible focus ring, one tab stop per tab list. |
| Business details | Plumbing done, **details needed** | `src/config/business.ts`. Blank fields display "Not provided" with a visible warning; nothing is invented. |
| Age consent | Done (interpretation) | 18+ stated in banner, Terms, Privacy and footer; no personal data is collected from anyone, so no parental-consent flow is needed. I was not sure what "keys data" meant. See open questions. |
| Unsubscribe link in emails | n/a | The service sends **no emails**. The privacy policy says so, and promises an unsubscribe link and prior consent if that ever changes. Nothing was added, because there is nothing to unsubscribe from. |
| Licence shares | Done | `/legal/third-parties` + `scripts/gen-licenses.mjs` (runs before every build). Attribution for football-data.org in the footer. |
| False images | Audited | No stock photos or illustrations. Crests come only from the provider's host (enforced allow-list) and only after opt-in; otherwise initials are shown. |
| Data deletion requests | Done | In-app "Download my data" and "Delete my data" (Settings and Privacy pages, deletes everything incl. consent record). Email route for anything server-side, with a configurable response time. |

## Only the owner can do these

1. **Supply business details** (legal name, address, contact and privacy emails, registration number if any) via the `VITE_BUSINESS_*` variables and redeploy.
2. **Get the legal texts reviewed** by a lawyer, then set `VITE_LEGAL_REVIEWED=true`.
3. **Read football-data.org's terms.** I could not confirm from public sources whether their free plan permits public/commercial use, re-serving their data to anonymous visitors (this app does, with a short CDN cache), or what attribution is required. Get written confirmation if in doubt. A footer attribution is included regardless.
4. **Check regulatory duties**: for example whether you must register with the Nigeria Data Protection Commission, and rules on gambling-adjacent content in your markets.
5. **Decide the governing law** in the Terms (default: Nigeria) and the privacy-request response time (default 30 days; promise only what you can meet).
6. **Commission an independent accessibility audit** and test with real screen-reader users. Automated tools catch only part of the problems.

## Known limits

* The legal pages are in English only.
* Vercel (the host) logs request data; retention is Vercel's and is not under this app's control.
* Contrast is verified by calculation on the design tokens, not by pixel measurement of every rendered state.
* The in-app deletion covers data in the browser. If you later add accounts, analytics, email or a database, the policies, banner categories, and storage list must be updated first (the tests will remind you for storage keys).

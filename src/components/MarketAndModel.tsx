import type { CSSProperties } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Dataset, ForecastOutcome } from '@/domain/types'
import { differenceFromMarket, impliedPercent, type MarketComparison } from '@/engine/odds'
import { explainForecast } from '@/engine/explain'
import { fmtKickoff, num, pct, timeAgo } from '@/lib/util'
import { Badge, Card, InfoTip, ProbBar, QualityBadge, SectionTitle } from './ui'

const OUTCOMES = [
  ['Home win', 'home'],
  ['Draw', 'draw'],
  ['Away win', 'away'],
] as const

const DECIMAL_HELP =
  'Decimal odds show the total return per unit staked, including the original stake. Odds of 2.00 mean a stake of 1 returns 2 in total if that outcome happens. This is a price, not a percentage.'
const IMPLIED_HELP =
  "Raw implied probability is 1 divided by the decimal odds. For 2.00 that is 1 ÷ 2.00 = 50%. This is a mathematical conversion, not a guarantee of the result. Market odds include the bookmaker's margin, so the three outcomes add up to more than 100%."

/**
 * Section C of Match Analysis: market prices exactly as the provider supplied them, with the implied probabilities
 * calculated from them. Shows an explicit empty state when no valid price exists, and never estimates a missing one.
 */
export function OddsSection({ market, dataset }: { market: MarketComparison | null; dataset: Pick<Dataset, 'oddsStatus' | 'mode'> }) {
  if (!market) {
    const reason =
      dataset.oddsStatus === 'not_in_plan'
        ? "Market odds aren't included in your current football-data.org plan. Odds are a separate paid add-on, so none are shown and none are estimated."
        : dataset.mode === 'demo'
          ? 'This is simulated demo data, which has no market odds. None are invented.'
          : 'The data provider did not supply valid odds for this match, so none are shown and no implied probabilities are calculated.'
    return (
      <Card>
        <SectionTitle title="Odds & Market Information" hint="Market prices, shown only when the data provider supplies valid ones." />
        <p role="status" className="flex gap-2 rounded-xl border border-line bg-surface-2/40 p-3 text-sm text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{reason}</span>
        </p>
      </Card>
    )
  }

  return (
    <Card>
      <SectionTitle
        title="Odds & Market Information"
        hint={`Match result (1X2). Source: ${market.source}${market.bookmaker ? ` (${market.bookmaker})` : ''}.`}
        action={dataset.mode === 'demo' ? <Badge tone="warn">Simulated demo data</Badge> : undefined}
      />
      <p className="mb-4 text-sm text-muted">
        Retrieved {timeAgo(market.retrievedAt)}
        {market.providerUpdatedAt ? `; the provider last updated them ${timeAgo(market.providerUpdatedAt)}` : ''}.
      </p>

      <div className="relative overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">Match result decimal odds and the probabilities they imply</caption>
          <thead className="bg-surface-2/40 text-left text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2.5 font-medium">Outcome</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Decimal odds <InfoTip text={DECIMAL_HELP} />
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Implied probability <InfoTip text={IMPLIED_HELP} />
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Without margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {OUTCOMES.map(([label, key], i) => {
              const pctValue = impliedPercent(market.decimal[key])
              return (
              <tr key={key}>
                <th scope="row" className="px-3 py-3 text-left font-medium">
                  {label}
                </th>
                <td className="px-3 py-3 text-right text-xl font-bold text-ink">{market.decimal[key].toFixed(2)}</td>
                <td className="px-3 py-3 text-right">
                  <span className="text-base font-semibold">{pctValue.toFixed(1)}%</span>
                  <span aria-hidden className="ml-auto mt-1.5 block h-1.5 max-w-[7rem] overflow-hidden rounded-full bg-surface-2">
                    <span className="mp-grow-x block h-full rounded-full bg-brand" style={{ width: `${pctValue}%`, '--d': `${200 + i * 150}ms` } as CSSProperties} />
                  </span>
                </td>
                <td className="px-3 py-3 text-right text-muted">{pct(market.marginAdjusted[key], 1)}</td>
              </tr>
              )
            })}
          </tbody>
          <tfoot className="border-t border-line text-muted">
            <tr>
              <th scope="row" className="px-3 py-2.5 text-left font-medium">Total</th>
              <td className="px-3 py-2.5" />
              <td className="px-3 py-2.5 text-right font-medium">{(market.aggregate * 100).toFixed(1)}%</td>
              <td className="px-3 py-2.5 text-right font-medium">100.0%</td>
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="mt-3 text-sm text-muted">
        The raw figures add up to {(market.aggregate * 100).toFixed(1)}%, which is {(market.margin * 100).toFixed(1)} points more than 100%. That excess is the bookmaker&apos;s margin. The
        &ldquo;without margin&rdquo; column rescales them to add up to 100%. That is one common convention, not the &ldquo;true&rdquo; probability.
      </p>
      <p className="mt-2 text-xs text-muted">
        Other markets, such as over/under goals, both teams to score and double chance, are not supplied by this data source, so they are not shown.
      </p>
      {market.warnings.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {market.warnings.map((w, i) => (
            <li key={i} className="flex gap-2 text-sm text-muted">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden /> {w}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/** The independent statistical estimate, clearly labelled, with its inputs, limits, and (if odds exist) the comparison. */
export function ModelSection({
  forecast,
  homeName,
  awayName,
  market,
  started,
}: {
  forecast: ForecastOutcome
  homeName: string
  awayName: string
  market: MarketComparison | null
  started: boolean
}) {
  if (!forecast.available) {
    return (
      <Card>
        <SectionTitle title="Model estimate" hint="An independent statistical estimate, shown only when there is enough validated data." />
        <p role="status" className="flex gap-2 text-sm">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden />
          <span>
            <strong className="text-warn">No estimate for this match.</strong> <span className="text-muted">{forecast.reason} Rather than show a number the data cannot support, the model gives none.</span>
          </span>
        </p>
      </Card>
    )
  }
  const diff = market ? differenceFromMarket(forecast.outcome, market) : null
  const pts = explainForecast(forecast, homeName, awayName)
  return (
    <Card>
      <SectionTitle
        title="Model estimate"
        hint={started ? 'Recomputed from information available before kickoff. Not saved to the track record.' : 'An independent statistical estimate (a Poisson goals model). It is an estimate, not a prediction.'}
        action={<QualityBadge quality={forecast.quality} />}
      />
      <ProbBar probs={forecast.outcome} homeLabel={homeName} awayLabel={awayName} />
      <p className="mt-3 text-sm text-muted">
        The model expects about <strong className="text-ink">{num(forecast.expectedGoals.home, 1)}</strong> goals for {homeName} and <strong className="text-ink">{num(forecast.expectedGoals.away, 1)}</strong> for {awayName}. These are the model&apos;s own figures,
        derived from past scoring, not the provider&apos;s xG.
      </p>

      {market && diff && (
        <div className="mt-4 overflow-x-auto">
          <h3 className="mb-1 text-sm font-semibold">Model estimate compared with the market</h3>
          <table className="w-full text-sm tabular-nums">
            <caption className="sr-only">Model estimate against margin-adjusted market-implied probability, per outcome</caption>
            <thead>
              <tr className="text-left text-xs text-muted">
                <th scope="col" className="pb-2 font-medium">Outcome</th>
                <th scope="col" className="pb-2 text-right font-medium">Model estimate</th>
                <th scope="col" className="pb-2 text-right font-medium">Market (without margin)</th>
                <th scope="col" className="pb-2 text-right font-medium">Model minus market</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {OUTCOMES.map(([label, k]) => (
                <tr key={k}>
                  <th scope="row" className="py-2 text-left font-normal">{label}</th>
                  <td className="py-2 text-right">{pct(forecast.outcome[k], 1)}</td>
                  <td className="py-2 text-right">{pct(market.marginAdjusted[k], 1)}</td>
                  <td className="py-2 text-right">
                    {diff[k] > 0 ? '+' : '−'}
                    {Math.abs(diff[k]).toFixed(1)} points
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            A gap only shows two different estimates disagreeing. The model is not automatically more accurate than the market, and a gap is not evidence of an opportunity or a likely profit.
          </p>
        </div>
      )}

      <h3 className="mb-2 mt-5 text-sm font-semibold">How the estimate was built</h3>
      <ul className="space-y-2.5">
        {pts.map((p, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <span className="mt-0.5 shrink-0">
              <Badge tone={p.kind === 'measured' ? 'cyan' : 'brand'}>{p.kind === 'measured' ? 'Counted' : 'Model'}</Badge>
            </span>
            <span>{p.text}</span>
          </li>
        ))}
      </ul>

      <h3 className="mb-2 mt-5 text-sm font-semibold">Limits and uncertainty</h3>
      <ul className="space-y-1.5">
        {forecast.warnings.map((w) => (
          <li key={w.code} className="flex gap-2 text-sm text-muted">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" aria-hidden /> {w.message}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-muted">
        Model {forecast.modelVersion}. Uses results up to {fmtKickoff(forecast.inputs.asOf, 'UTC')} UTC (the match&apos;s kickoff); data retrieved {timeAgo(forecast.inputs.dataFetchedAt)}. &ldquo;Data&rdquo; shows
        how much history was available ({pct(forecast.dataCompleteness)}), not how likely the estimate is to be right. How well estimates like this have performed is on the{' '}
        <Link to="/fixtures" className="text-brand underline">
          Fixtures page, under &ldquo;Model track record&rdquo;
        </Link>
        .
      </p>
    </Card>
  )
}

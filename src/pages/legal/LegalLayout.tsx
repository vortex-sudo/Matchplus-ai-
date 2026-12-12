import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { BUSINESS, NOT_PROVIDED, missingBusinessDetails } from '@/config/business'
import { useDocumentTitle } from '@/components/ui'

export function LegalLayout({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  useDocumentTitle(title)
  const missing = missingBusinessDetails()
  return (
    <article className="mx-auto max-w-3xl">
      <nav aria-label="Breadcrumb" className="mb-3 text-sm text-muted">
        <Link to="/" className="hover:text-ink">Home</Link> / <span>{title}</span>
      </nav>
      <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated: {BUSINESS.legalLastUpdated}</p>
      {intro && <p className="mt-4 text-base">{intro}</p>}

      {!BUSINESS.legalReviewed && (
        <p role="note" className="mt-5 flex gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>Draft: this text has not yet been reviewed by a qualified lawyer. It describes how the service works today, but it is not legal advice.</span>
        </p>
      )}
      {missing.length > 0 && (
        <p role="note" className="mt-3 flex gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm text-warn">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            The operator of this site has not yet published all of its business details ({missing.join(', ')}). Until they do, some contact points below show "{NOT_PROVIDED}".
          </span>
        </p>
      )}

      <div className="mt-6 space-y-8 text-[15px] leading-relaxed [&_a]:text-brand [&_a]:underline [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-semibold [&_h3]:mb-1 [&_h3]:mt-4 [&_h3]:font-semibold [&_li]:mt-1 [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </article>
  )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

export function DataTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="relative overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[560px] text-sm">
        <thead className="bg-surface text-left">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-3 py-2 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line align-top">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} scope="row" className="px-3 py-2 text-left font-medium">
                    {c}
                  </th>
                ) : (
                  <td key={j} className="px-3 py-2 text-muted">
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** mailto link, or an honest "not provided" when no address has been configured. */
export function EmailLink({ address, subject }: { address: string; subject?: string }) {
  if (!address) return <span className="text-warn">{NOT_PROVIDED}</span>
  return <a href={`mailto:${address}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`}>{address}</a>
}

export function OperatorBlock() {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-xl border border-line bg-surface p-4 text-sm">
      <dt className="text-muted">Service</dt>
      <dd>{BUSINESS.productName}</dd>
      <dt className="text-muted">Operated by</dt>
      <dd>{BUSINESS.legalName || <span className="text-warn">{NOT_PROVIDED}</span>}</dd>
      {BUSINESS.registrationNumber && (
        <>
          <dt className="text-muted">Registration no.</dt>
          <dd>{BUSINESS.registrationNumber}</dd>
        </>
      )}
      <dt className="text-muted">Address</dt>
      <dd>{BUSINESS.address ? `${BUSINESS.address}, ${BUSINESS.country}` : <span className="text-warn">{NOT_PROVIDED}</span>}</dd>
      <dt className="text-muted">Email</dt>
      <dd>
        <EmailLink address={BUSINESS.contactEmail} />
      </dd>
      <dt className="text-muted">Privacy requests</dt>
      <dd>
        <EmailLink address={BUSINESS.privacyEmail} subject="Privacy request" />
      </dd>
      {BUSINESS.phone && (
        <>
          <dt className="text-muted">Phone</dt>
          <dd>{BUSINESS.phone}</dd>
        </>
      )}
    </dl>
  )
}

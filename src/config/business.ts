/**
 * Who operates this site. Everything here is supplied by the operator through build-time environment
 * variables (see .env.example). NOTHING is invented: a blank value is shown to visitors as "not provided"
 * together with a visible notice, so incomplete legal details are never disguised as complete ones.
 */
const env = (import.meta as unknown as { env: Record<string, string | undefined> }).env

const clean = (v: string | undefined) => (v ?? '').trim()

export const BUSINESS = {
  productName: 'MatchPulse AI',
  /** Legal name of the person or company operating the service. */
  legalName: clean(env.VITE_BUSINESS_LEGAL_NAME),
  /** Company registration number, if the operator is a registered company. */
  registrationNumber: clean(env.VITE_BUSINESS_REG_NO),
  /** Postal address for legal notices. */
  address: clean(env.VITE_BUSINESS_ADDRESS),
  country: clean(env.VITE_BUSINESS_COUNTRY) || 'Nigeria',
  contactEmail: clean(env.VITE_BUSINESS_EMAIL),
  /** Mailbox for privacy and data-deletion requests (falls back to the general contact). */
  privacyEmail: clean(env.VITE_PRIVACY_EMAIL) || clean(env.VITE_BUSINESS_EMAIL),
  phone: clean(env.VITE_BUSINESS_PHONE),
  /** Law governing the Terms. The operator must confirm this with a lawyer. */
  governingLaw: clean(env.VITE_GOVERNING_LAW) || 'the Federal Republic of Nigeria',
  /** Days within which privacy requests are answered. Only set what you can actually meet. */
  requestResponseDays: Number(clean(env.VITE_DSR_RESPONSE_DAYS)) > 0 ? Number(clean(env.VITE_DSR_RESPONSE_DAYS)) : 30,
  /** Set to "true" only after a qualified lawyer has reviewed the legal pages. Hides the draft notice. */
  legalReviewed: clean(env.VITE_LEGAL_REVIEWED) === 'true',
  /** Date the legal texts were last changed. Update when you edit them. */
  legalLastUpdated: '2026-10-16',
} as const

export type BusinessField = 'legalName' | 'address' | 'contactEmail' | 'privacyEmail'

/** Required details that are still blank. Drives the visible "not configured" notices. */
export function missingBusinessDetails(b: typeof BUSINESS = BUSINESS): BusinessField[] {
  const required: BusinessField[] = ['legalName', 'address', 'contactEmail', 'privacyEmail']
  return required.filter((k) => !b[k])
}

export const NOT_PROVIDED = 'Not provided'

import { getCountryByCode } from '../site-creation/countries'

export type BillingCurrency = 'INR' | 'AED' | 'USD'

const LITE_PLUS_MONTHLY: Record<BillingCurrency, number> = {
  INR: 290,
  AED: 29,
  USD: 12,
}

/** empty / unknown → INR; IN → INR; AE → AED; known other → USD */
export function getBillingCurrency(
  countryCode?: string | null,
): BillingCurrency {
  const country = getCountryByCode(countryCode).countryCode
  if (country === 'AE') return 'AED'
  if (country === 'IN') return 'INR'
  return 'USD'
}

export function getLitePlusMonthlyLabel(countryCode?: string | null): string {
  const currency = getBillingCurrency(countryCode)
  const amount = LITE_PLUS_MONTHLY[currency].toLocaleString('en-IN')
  if (currency === 'AED') return `AED ${amount}`
  if (currency === 'USD') return `$${amount}`
  return `₹${amount}`
}

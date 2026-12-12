import { getCountryByCode } from '../data/countries'

export type BillingCurrency = 'INR' | 'AED' | 'USD'
export type BillingPlanId = 'lite' | 'litePlus' | 'pro'
export type BillingInterval = 'monthly' | 'yearly'

/** Xpress subscription display only (not storefront product currency). */
const PLAN_PRICES: Record<
  BillingPlanId,
  Record<BillingCurrency, { monthly: number; yearly: number }>
> = {
  lite: {
    INR: { monthly: 99, yearly: 1089 },
    AED: { monthly: 12, yearly: 132 },
    USD: { monthly: 6, yearly: 66 },
  },
  litePlus: {
    INR: { monthly: 290, yearly: 3190 },
    AED: { monthly: 29, yearly: 319 },
    USD: { monthly: 12, yearly: 132 },
  },
  pro: {
    INR: { monthly: 980, yearly: 7840 },
    AED: { monthly: 79, yearly: 632 },
    USD: { monthly: 27, yearly: 216 },
  },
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

/** e.g. ₹99, AED 12, $6 */
export function formatBillingMoney(
  amount: number,
  countryCode?: string | null,
): string {
  const currency = getBillingCurrency(countryCode)
  const n = amount.toLocaleString('en-IN')
  if (currency === 'AED') return `AED ${n}`
  if (currency === 'USD') return `$${n}`
  return `₹${n}`
}

export function getPlanPrice(
  plan: BillingPlanId,
  countryCode?: string | null,
  interval: BillingInterval = 'monthly',
): { currency: BillingCurrency; amount: number; label: string } {
  const currency = getBillingCurrency(countryCode)
  const amount = PLAN_PRICES[plan][currency][interval]
  return {
    currency,
    amount,
    label: formatBillingMoney(amount, countryCode),
  }
}

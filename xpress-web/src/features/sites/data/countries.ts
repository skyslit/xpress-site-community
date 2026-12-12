import countriesJson from './countries.json'

export type CountryTaxUi = {
  label: string
  idLabel: string
  /** Standard national VAT/GST rate percent. */
  rate: number
}

export function getDefaultTaxRate(countryCode?: string | null): number {
  return getCountryByCode(countryCode).tax.rate
}

export type Country = {
  countryName: string
  countryCode: string
  /** E.164 dial prefix, e.g. "+91". */
  dialCode: string
  flagEmoji: string
  currencySymbol: string
  currencyIso: string
  currencyLabel: string
  tax: CountryTaxUi
}

export const COUNTRIES = countriesJson as Country[]

export function getCountryByCode(countryCode?: string | null): Country {
  const code = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : ''
  return (
    COUNTRIES.find((c) => c.countryCode === code) ??
    COUNTRIES.find((c) => c.countryCode === 'IN')!
  )
}

/** A saved country code displays as its name. A name is left as entered. */
export function countryNameFromCode(value?: string | null): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return ''
  return COUNTRIES.find((country) => country.countryCode === raw.toUpperCase())?.countryName ?? raw
}

export type SiteCountry = {
  countryCode: string
  countryName: string
  currencySymbol: string
  taxLabel: string
  taxIdLabel: string
  defaultTaxRate: number
  isIndia: boolean
}

type SiteCountryInput = {
  countryCode?: string | null
  country?: string | null
  currencySymbol?: string | null
  meta?: {
    countryCode?: string | null
    country?: string | null
    currencySymbol?: string | null
  } | null
} | null

const INDIA_SITE: SiteCountry = {
  countryCode: 'IN',
  countryName: 'India',
  currencySymbol: '₹',
  taxLabel: 'GST',
  taxIdLabel: 'GST Number',
  defaultTaxRate: getDefaultTaxRate('IN'),
  isIndia: true,
}

function text(value?: string | null): string {
  return value?.trim() ?? ''
}

/** Site document fields. A missing country code is India. */
export function getSiteCountry(source?: SiteCountryInput): SiteCountry {
  const meta = source?.meta
  const countryCode = text(meta?.countryCode ?? source?.countryCode).toUpperCase()
  if (!countryCode || countryCode === 'IN') return INDIA_SITE
  const country = getCountryByCode(countryCode)
  return {
    countryCode,
    countryName: text(meta?.country ?? source?.country),
    currencySymbol: text(meta?.currencySymbol ?? source?.currencySymbol),
    taxLabel: country.tax.label,
    taxIdLabel: country.tax.idLabel,
    defaultTaxRate: country.tax.rate,
    isIndia: false,
  }
}

import { readFileSync } from 'fs'
import { join } from 'path'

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
  currencySymbol: string
  currencyIso: string
  currencyLabel: string
  /** Multiply INR seed amounts by this (India = 1). */
  purchasingPowerValue: number
  tax: CountryTaxUi
}

/** Scale an INR seed money amount into the site's local currency units (nearest whole). */
export function scaleSeedMoney(amountInr: number, country: Country): number {
  return Math.round(amountInr * country.purchasingPowerValue)
}

let cachedCountries: Country[] | null = null

function loadCountries(): Country[] {
  if (cachedCountries) return cachedCountries
  cachedCountries = JSON.parse(
    readFileSync(join(process.cwd(), 'data', 'site-creation', 'countries.json'), 'utf-8'),
  ) as Country[]
  return cachedCountries
}

export function isKnownCountryCode(countryCode?: string | null): boolean {
  const code = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : ''
  if (!code) return false
  return loadCountries().some((c) => c.countryCode === code)
}

export function getCountryByCode(countryCode?: string | null): Country {
  const countries = loadCountries()
  const code = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : ''
  return countries.find((c) => c.countryCode === code)
    ?? countries.find((c) => c.countryCode === 'IN')!
}

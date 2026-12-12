export type StoreCountry = {
  currencyIso: string
  currencySymbol: string
  currencyLabel: string
  countryCode: string
  dialCode: string
  taxLabel: string
  taxIdLabel: string
  isIndia: boolean
}

const INDIA: StoreCountry = {
  currencyIso: 'INR',
  currencySymbol: '₹',
  currencyLabel: 'Indian Rupee',
  countryCode: 'IN',
  dialCode: '+91',
  taxLabel: 'GST',
  taxIdLabel: 'GST Number',
  isIndia: true,
}

/** Currency + tax + dial from sites.meta or countryData; missing → India. */
export function getStoreCountry(source: unknown): StoreCountry {
  const record = (source && typeof source === 'object' ? source : {}) as Record<string, any>
  const bag = record.meta && typeof record.meta === 'object' ? record.meta : record

  const countryCode = String(bag.countryCode || '').trim().toUpperCase() || INDIA.countryCode
  const isIndia = countryCode === 'IN'

  return {
    currencyIso: String(bag.currencyIso || '').trim().toUpperCase() || INDIA.currencyIso,
    currencySymbol: String(bag.currencySymbol || '').trim() || INDIA.currencySymbol,
    currencyLabel: String(bag.currencyLabel || '').trim() || INDIA.currencyLabel,
    countryCode,
    dialCode: String(bag.dialCode || '').trim() || INDIA.dialCode,
    taxLabel: isIndia ? INDIA.taxLabel : 'Tax',
    taxIdLabel: isIndia ? INDIA.taxIdLabel : 'Tax ID',
    isIndia,
  }
}

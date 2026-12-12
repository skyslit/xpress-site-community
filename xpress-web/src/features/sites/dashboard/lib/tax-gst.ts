import type { TaxSettings } from '@/features/sites/api/tax-settings.schemas'

export type TaxGstSettings = {
  gstEnabled: boolean
  gstNumber: string
  selectedState: string
  defaultGstRate: string
  defaultHsnSac: string
  taxInclusive: boolean
}

/** Matches expo tax-settings Indian states list. */
export const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const

export const GST_NUMBER_MAX_LENGTH = 15
export const HSN_SAC_MAX_LENGTH = 8
export const GST_RATE_MAX_LENGTH = 2

export const getTaxConfigSummary = (
  settings: TaxGstSettings,
  {
    taxLabel,
    isIndia,
    defaultTaxRate,
  }: { taxLabel: string; isIndia: boolean; defaultTaxRate: number },
) => {
  const rate = settings.defaultGstRate.trim() || String(defaultTaxRate)
  const hsn = settings.defaultHsnSac.trim() || 'Not set'

  if (!settings.gstEnabled) {
    return {
      title: 'Current Tax Configuration',
      body: 'No tax will be calculated. All prices are final.',
      meta: null as string | null,
    }
  }

  if (isIndia) {
    return {
      title: 'Current Tax Configuration',
      body: `${taxLabel} will be calculated at ${rate}% based on your registered state and applied to all products.`,
      meta: `Default HSN/SAC: ${hsn} • Rate: ${rate}%`,
    }
  }

  return {
    title: 'Current Tax Configuration',
    body: `${taxLabel} will be calculated at ${rate}% and applied to all products.`,
    meta: `Rate: ${rate}%`,
  }
}

export const fromTaxSettingsApi = (settings: TaxSettings): TaxGstSettings => ({
  gstEnabled: settings.gstEnabled,
  gstNumber: settings.gstNumber,
  selectedState: settings.selectedState,
  defaultGstRate: String(settings.defaultGstRate),
  defaultHsnSac: settings.defaultHsnSac,
  taxInclusive: settings.taxInclusive,
})

export const toTaxSettingsApi = (
  settings: TaxGstSettings,
  defaultTaxRate: number,
): TaxSettings => ({
  gstEnabled: settings.gstEnabled,
  gstNumber: settings.gstNumber.trim(),
  selectedState: settings.selectedState.trim(),
  defaultGstRate: Number.parseInt(settings.defaultGstRate, 10) || defaultTaxRate,
  defaultHsnSac: settings.defaultHsnSac.trim(),
  taxInclusive: settings.taxInclusive,
})

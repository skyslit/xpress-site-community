import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const taxSettingsSchema = z.object({
  gstEnabled: z.boolean(),
  gstNumber: z.string(),
  selectedState: z.string(),
  defaultGstRate: z.number().min(0).max(100),
  defaultHsnSac: z.string(),
  taxInclusive: z.boolean(),
})

export const putTaxSettingsBodySchema = z.object({
  taxSettings: taxSettingsSchema,
})

export type TaxSettings = z.infer<typeof taxSettingsSchema>

export function defaultTaxSettingsForCountry(defaultGstRate: number): TaxSettings {
  return {
    gstEnabled: false,
    gstNumber: '',
    selectedState: '',
    defaultGstRate,
    defaultHsnSac: '',
    taxInclusive: false,
  }
}

/** India-only required fields when tax is enabled. */
export function validateTaxSettingsForCountry(
  settings: TaxSettings,
  countryCode: string,
): Array<{ path: string; message: string }> {
  if (!settings.gstEnabled || countryCode !== 'IN') return []

  const issues: Array<{ path: string; message: string }> = []

  if (settings.gstNumber.trim().length === 0) {
    issues.push({
      path: 'gstNumber',
      message: 'GST number is required when GST is enabled',
    })
  }

  if (settings.selectedState.trim().length === 0) {
    issues.push({
      path: 'selectedState',
      message: 'Selected state is required when GST is enabled',
    })
  }

  if (settings.defaultHsnSac.trim().length === 0) {
    issues.push({
      path: 'defaultHsnSac',
      message: 'Default HSN/SAC code is required when GST is enabled',
    })
  }

  return issues
}

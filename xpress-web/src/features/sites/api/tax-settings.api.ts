import { client } from '@/lib/http/client'
import {
  taxSettingsResponseSchema,
  taxSettingsSchema,
  type TaxSettings,
} from './tax-settings.schemas'

export const fetchTaxSettings = async (siteId: string): Promise<TaxSettings> => {
  const { data } = await client.get('/sites/v1/store/tax-settings', {
    params: { siteId },
  })
  return taxSettingsResponseSchema.parse(data).taxSettings
}

export const updateTaxSettings = async (
  siteId: string,
  taxSettings: TaxSettings,
): Promise<TaxSettings> => {
  const body = taxSettingsSchema.parse(taxSettings)
  const { data } = await client.put(
    '/sites/v1/store/tax-settings',
    { taxSettings: body },
    { params: { siteId } },
  )
  return taxSettingsResponseSchema.parse(data).taxSettings
}

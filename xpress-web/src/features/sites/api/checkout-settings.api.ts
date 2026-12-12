import { client } from '@/lib/http/client'
import {
  checkoutSettingsResponseSchema,
  checkoutSettingsSchema,
  type CheckoutSettings,
} from './checkout-settings.schemas'

export const fetchCheckoutSettings = async (siteId: string): Promise<CheckoutSettings> => {
  const { data } = await client.get('/sites/v1/store/checkout-settings', {
    params: { siteId },
  })
  return checkoutSettingsResponseSchema.parse(data).checkoutSettings
}

export const updateCheckoutSettings = async (
  siteId: string,
  checkoutSettings: CheckoutSettings,
): Promise<CheckoutSettings> => {
  const body = checkoutSettingsSchema.parse(checkoutSettings)
  const { data } = await client.put(
    '/sites/v1/store/checkout-settings',
    { checkoutSettings: body },
    { params: { siteId } },
  )
  return checkoutSettingsResponseSchema.parse(data).checkoutSettings
}

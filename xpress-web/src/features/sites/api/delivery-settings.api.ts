import { client } from '@/lib/http/client'
import {
  deliveryOptionsPutResponseSchema,
  deliverySettingsResponseSchema,
  internationalOptionPutResponseSchema,
  storeAddressPutResponseSchema,
  type DeliveryOption,
  type DeliverySettings,
  type InternationalOption,
  type StoreAddressRecord,
} from './delivery-settings.schemas'

export const fetchDeliverySettings = async (siteId: string): Promise<DeliverySettings> => {
  const { data } = await client.get('/sites/v1/store/delivery-settings', {
    params: { siteId },
  })
  return deliverySettingsResponseSchema.parse(data)
}

export const updateDeliveryOptions = async (
  siteId: string,
  deliveryOptions: DeliveryOption[],
): Promise<DeliveryOption[]> => {
  const { data } = await client.put(
    '/sites/v1/store/delivery-options',
    { deliveryOptions },
    { params: { siteId } },
  )
  return deliveryOptionsPutResponseSchema.parse(data).deliveryOptions
}

export type StoreAddressInput = {
  name: string
  phone: string
  fullAddress: string
  city: string
  pincode: string
}

export const saveStoreAddress = async (
  siteId: string,
  address: StoreAddressInput,
): Promise<StoreAddressRecord> => {
  const { data } = await client.put('/sites/v1/store/store-address', address, {
    params: { siteId },
  })
  return storeAddressPutResponseSchema.parse(data).storeAddress
}

export const saveInternationalOption = async (
  siteId: string,
  internationalOption: InternationalOption,
): Promise<InternationalOption> => {
  const { data } = await client.put(
    '/sites/v1/store/international-option',
    { internationalOption },
    { params: { siteId } },
  )
  return internationalOptionPutResponseSchema.parse(data).internationalOption
}

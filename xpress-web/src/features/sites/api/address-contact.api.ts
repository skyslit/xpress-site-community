import { client } from '@/lib/http/client'
import {
  addressContactResponseSchema,
  type AddressContact,
} from './address-contact.schemas'

export const fetchAddressContact = async (siteId: string): Promise<AddressContact> => {
  const { data } = await client.get('/sites/v1/address-contact', {
    params: { siteId },
  })
  return addressContactResponseSchema.parse(data).addressContact
}

export const updateAddressContact = async (
  siteId: string,
  addressContact: AddressContact,
): Promise<AddressContact> => {
  const { data } = await client.put(
    '/sites/v1/address-contact',
    { addressContact },
    { params: { siteId } },
  )
  return addressContactResponseSchema.parse(data).addressContact
}

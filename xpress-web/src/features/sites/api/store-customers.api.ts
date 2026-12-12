import { client } from '@/lib/http/client'
import {
  customerDetailsListResponseSchema,
  saveCustomerResponseSchema,
  type SavedCustomer,
} from './store-customers.schemas'

export const fetchSavedCustomers = async (
  siteId: string,
  limit = 1000,
): Promise<SavedCustomer[]> => {
  const { data } = await client.get('/sites/v1/store/customer-details', {
    params: { siteId, limit },
  })
  return customerDetailsListResponseSchema.parse(data).customerDetails
}

export const saveSavedCustomer = async (
  siteId: string,
  payload: {
    customerInfo: { name: string; email?: string; phone?: string; secondaryPhone?: string }
    deliveryAddress: {
      name?: string
      address: string
      city: string
      state: string
      pinCode: string
      country?: string
      phone?: string
    }
  },
): Promise<SavedCustomer> => {
  const { data } = await client.post('/sites/v1/store/customer-details', {
    siteId,
    ...payload,
  })
  return saveCustomerResponseSchema.parse(data).customerDetail
}

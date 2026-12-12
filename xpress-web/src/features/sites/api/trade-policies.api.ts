import { client } from '@/lib/http/client'
import {
  tradePoliciesResponseSchema,
  tradePoliciesSchema,
  type TradePolicies,
} from './trade-policies.schemas'

export const fetchTradePolicies = async (siteId: string): Promise<TradePolicies> => {
  const { data } = await client.get('/sites/v1/store/trade-policies', {
    params: { siteId },
  })
  return tradePoliciesResponseSchema.parse(data).tradePolicies
}

export const updateTradePolicies = async (
  siteId: string,
  tradePolicies: TradePolicies,
): Promise<TradePolicies> => {
  const body = tradePoliciesSchema.parse(tradePolicies)
  const { data } = await client.put(
    '/sites/v1/store/trade-policies',
    { tradePolicies: body },
    { params: { siteId } },
  )
  return tradePoliciesResponseSchema.parse(data).tradePolicies
}

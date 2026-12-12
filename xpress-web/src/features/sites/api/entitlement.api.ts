import { client } from '@/lib/http/client'
import {
  entitlementsResponseSchema,
  type Entitlement,
} from './entitlement.schemas'

export const fetchEntitlements = async (): Promise<Entitlement[]> => {
  const { data } = await client.get('/entitlements/v1')
  return entitlementsResponseSchema.parse(data).entitlements
}

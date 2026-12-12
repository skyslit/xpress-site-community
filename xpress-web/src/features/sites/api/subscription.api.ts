import { client } from '@/lib/http/client'
import {
  cancelSubscriptionResponseSchema,
  liveStatusResponseSchema,
  subscriptionStateSchema,
  syncSubscriptionResponseSchema,
  type SubscriptionState,
} from './subscription.schemas'

export const fetchSubscriptionState = async (siteId: string): Promise<SubscriptionState> => {
  const { data } = await client.get('/sites/v1/subscription-state', { params: { siteId } })
  return subscriptionStateSchema.parse(data)
}

export const syncSubscription = async (siteId: string): Promise<boolean> => {
  const { data } = await client.post('/sites/v1/sync-subscription', { siteId })
  const parsed = syncSubscriptionResponseSchema.parse(data)
  return parsed.success
}

export const updateSiteLiveStatus = async (siteId: string): Promise<void> => {
  const { data } = await client.put('/sites/v1/live-status', { siteId })
  liveStatusResponseSchema.parse(data)
}

export const cancelSubscription = async (
  siteId: string,
  customerItemId: string,
): Promise<string> => {
  const { data } = await client.post('/sites/v1/cancel-subscription', {
    siteId,
    customerItemId,
  })
  const parsed = cancelSubscriptionResponseSchema.parse(data)
  return parsed.message ?? 'Subscription cancelled successfully'
}

export type { SubscriptionState }

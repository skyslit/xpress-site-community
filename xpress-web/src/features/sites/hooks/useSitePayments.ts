import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { cancelSubscription, syncSubscription } from '../api/subscription.api'
import type { Site } from '../api/sites.api'
import { useOpenPaymentPage } from './useOpenPaymentPage'
import { useSubscriptionState } from './useSubscriptionState'

const ACTIVE_STATUSES = new Set(['active', 'cancelled', 'pending', 'paused'])
const PROCESSING_STATUSES = new Set(['created', 'authenticated'])

export const useSitePayments = (site: Site) => {
  const siteId = site.siteId
  const queryClient = useQueryClient()
  const { openPaymentPage, isOpening, error: paymentError } = useOpenPaymentPage()
  const query = useSubscriptionState(siteId)
  const syncedRef = useRef(false)

  const state = query.data
  const subscriptionStatus = state?.subscriptionStatus ?? null

  const isActive = Boolean(
    state?.hasSubscription && subscriptionStatus && ACTIVE_STATUSES.has(subscriptionStatus),
  )

  const isProcessing = Boolean(
    state?.hasSubscription &&
      subscriptionStatus &&
      PROCESSING_STATUSES.has(subscriptionStatus),
  )

  useEffect(() => {
    if (!siteId || !state || syncedRef.current) return
    if (state.customer?.subscription?.status !== 'created') return

    syncedRef.current = true
    void syncSubscription(siteId).then(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.subscription.state(siteId) })
    })
  }, [siteId, state, queryClient])

  const activateSite = (returnTo?: string) =>
    openPaymentPage({ site, mode: 'change_plan', returnTo })

  const changePlan = (returnTo?: string) =>
    openPaymentPage({ site, mode: 'renew', returnTo })

  const cancelSiteSubscription = async (customerItemId: string) => {
    const message = await cancelSubscription(siteId, customerItemId)
    await queryClient.invalidateQueries({ queryKey: queryKeys.subscription.state(siteId) })
    return message
  }

  return {
    ...query,
    state,
    subscriptionStatus,
    isActive,
    isProcessing,
    isOpening,
    paymentError,
    activateSite,
    changePlan,
    cancelSiteSubscription,
  }
}

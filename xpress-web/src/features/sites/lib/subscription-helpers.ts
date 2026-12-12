import type { SubscriptionState } from '../api/subscription.api'

export type SitePlan = 'free' | 'lite' | 'litePlus' | 'pro' | 'commercial'

export const TRIAL_DAYS = 3

const SUCCESS_VERIFIED_STATUSES = new Set(['active', 'authenticated'])

export const getCurrentPlan = (state?: SubscriptionState | null): SitePlan => {
  const plan = state?.customer?.subscription?.notes?.plan
  if (plan === 'lite' || plan === 'litePlus' || plan === 'pro' || plan === 'commercial') {
    return plan
  }
  return 'free'
}

export const isLitePlan = (plan: SitePlan): boolean => plan === 'lite' || plan === 'free'

export const isCheckoutSuccessVerified = (state: SubscriptionState): boolean => {
  if (!state.hasSubscription) return false

  const status = state.subscriptionStatus
  if (status && SUCCESS_VERIFIED_STATUSES.has(status)) return true
  if (state.paymentStatus === 'success' && !state.isExpired) return true

  return false
}

export type SubscriptionBannerType = 'trial' | 'expiring_soon' | 'expired' | 'payment_failed' | null

const isPartnerUser = (roles: string[] | undefined): boolean =>
  roles?.includes('PARTNER') ?? false

export const shouldShowPaymentFailedModal = (state: SubscriptionState): boolean =>
  state.isExpired &&
  !state.blockAppUsage &&
  state.autoPay === true &&
  state.paymentStatus === 'failed'

export const shouldShowRenewNowModal = (state: SubscriptionState): boolean =>
  state.isExpired && !state.blockAppUsage && state.autoPay === false

export const shouldShowExpiredOverlay = (
  state: SubscriptionState | undefined,
  roles: string[] | undefined,
): boolean => state?.blockAppUsage === true && !isPartnerUser(roles)

export const getSubscriptionBannerType = (
  state: SubscriptionState,
): SubscriptionBannerType => {
  if (!state.showBanner) return null
  if (state.isTrialMode) return 'trial'
  if (state.autoPay) {
    if (state.isExpired && state.paymentStatus === 'failed') return 'payment_failed'
    return null
  }
  if (state.isExpired) return 'expired'
  if (state.isExpiringSoon) return 'expiring_soon'
  return null
}

export const formatExpiredAgo = (days: number): string => {
  if (days === 0) return 'today'
  if (days === 1) return 'yesterday'
  return `${days} days ago`
}

export const formatExpiresIn = (days: number): string => {
  if (days === 0) return 'today'
  if (days === 1) return 'tomorrow'
  return `in ${days} days`
}

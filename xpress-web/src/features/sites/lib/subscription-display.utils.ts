import type { SitePlan } from './subscription-helpers'

const formatSubscriptionDate = (
  timestamp: number | null | undefined,
  options: Intl.DateTimeFormatOptions,
): string | null => {
  if (!timestamp) return null
  return new Intl.DateTimeFormat('en-IN', options).format(new Date(timestamp * 1000))
}

export const formatSubscriptionEndDate = (timestamp: number | null | undefined): string | null =>
  formatSubscriptionDate(timestamp, { day: '2-digit', month: 'short', year: 'numeric' })

const PLAN_DISPLAY_NAMES: Record<SitePlan, string> = {
  free: 'Free',
  lite: 'Lite',
  litePlus: 'Lite Plus',
  pro: 'Pro',
  commercial: 'Commercial',
}

export const formatPlanName = (plan?: string): string => {
  if (!plan) return 'Subscription Plan'
  return PLAN_DISPLAY_NAMES[plan as SitePlan] ?? 'Subscription Plan'
}

export const customerIdFromState = (customer: { _id?: unknown } | null | undefined): string | null => {
  const id = customer?._id
  if (typeof id === 'string') return id
  if (typeof id === 'object' && id !== null && '$oid' in id) {
    return String((id as { $oid: string }).$oid)
  }
  return null
}

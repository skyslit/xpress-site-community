import { ApiError } from '@/lib/http/errors'
import type { SiteMediaUsage } from '@/features/sites/api/site-files.api'
import { getPlanPrice } from '@/features/sites/lib/billing-plan-price'

const NEAR_QUOTA_RATIO = 0.9

type UsageBytes = Pick<SiteMediaUsage, 'usedBytes' | 'limitBytes'> | null | undefined

export const isMediaQuotaExceeded = (usage: UsageBytes): boolean => {
  if (!usage || usage.limitBytes <= 0) return false
  return usage.usedBytes >= usage.limitBytes
}

export const isNearMediaQuota = (usage: UsageBytes): boolean => {
  if (!usage || usage.limitBytes <= 0) return false
  if (isMediaQuotaExceeded(usage)) return false
  return usage.usedBytes / usage.limitBytes >= NEAR_QUOTA_RATIO
}

/** Max media tiers share the same ceiling — no further plan upgrade for storage. */
export const canUpgradeMediaQuota = (plan: string | null | undefined): boolean =>
  plan !== 'pro' && plan !== 'commercial'

/** Keep in sync with API `VIDEO_UPLOAD_PLAN_IDS`. */
export const canUploadSiteVideo = (plan: string | null | undefined): boolean =>
  plan === 'litePlus' || plan === 'pro' || plan === 'commercial'

export function getVideoUploadPlanMessage(countryCode?: string | null): string {
  const { label } = getPlanPrice('litePlus', countryCode)
  return `Video upload requires the ${label} plan or higher.`
}

export const isMediaQuotaError = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 413

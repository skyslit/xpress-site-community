import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import {
  PLAN_MEDIA_QUOTA_BYTES,
  VIDEO_UPLOAD_PLAN_IDS,
  type MediaQuotaPlanId,
} from '../../config/plan-media-quota'
import { serviceError } from '../store-coupons/schemas'
import { getLitePlusMonthlyLabel } from '../payments/billing-currency'

async function videoUploadPlanMessage(siteId: string): Promise<string> {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'meta.countryCode': 1 } },
    )
  const label = getLitePlusMonthlyLabel(site?.meta?.countryCode)
  return `Video upload requires the ${label} plan or higher.`
}

export type SiteMediaKind = 'images' | 'videos' | 'reviews'

export type SiteMediaUsage = {
  plan: MediaQuotaPlanId
  usedBytes: number
  limitBytes: number
  imagesBytes: number
  imagesCount: number
  videosBytes: number
  videosCount: number
  reviewsBytes: number
  reviewsCount: number
}

type MediaUsageCounters = Omit<SiteMediaUsage, 'plan' | 'limitBytes'>

const KIND_BYTES_FIELD = {
  images: 'imagesBytes',
  videos: 'videosBytes',
  reviews: 'reviewsBytes',
} as const satisfies Record<SiteMediaKind, keyof MediaUsageCounters>

const KIND_COUNT_FIELD = {
  images: 'imagesCount',
  videos: 'videosCount',
  reviews: 'reviewsCount',
} as const satisfies Record<SiteMediaKind, keyof MediaUsageCounters>

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

/** Latest customer for site → paid plan id, else trial. */
/**
 * Plan for quota and feature gates (videos, team invites). Read from the
 * xpress-defense subscription state, the same source the admin app uses, so the
 * gates always agree with what the site shows.
 */
export async function resolveSitePlanId(siteId: string): Promise<MediaQuotaPlanId> {
  let state
  try {
    state = await xpressSecurity.subscriptions.getSubscriptionStateBySiteId(siteId)
  } catch {
    // Unknown or malformed site id: most restrictive plan, as before.
    return 'trial'
  }

  if (state.isTrialMode) {
    return 'trial'
  }

  const subscription = state.customer?.subscription as { notes?: { plan?: unknown } } | undefined
  const rawPlan = subscription?.notes?.plan
  if (typeof rawPlan === 'string' && rawPlan in PLAN_MEDIA_QUOTA_BYTES) {
    return rawPlan as MediaQuotaPlanId
  }

  return 'trial'
}

function countersFromDoc(doc: Record<string, unknown> | null): MediaUsageCounters {
  const d = doc ?? {}
  return {
    usedBytes: num(d.usedBytes),
    imagesBytes: num(d.imagesBytes),
    imagesCount: num(d.imagesCount),
    videosBytes: num(d.videosBytes),
    videosCount: num(d.videosCount),
    reviewsBytes: num(d.reviewsBytes),
    reviewsCount: num(d.reviewsCount),
  }
}

/** `$add` then floor at 0 (pipeline update). */
function flooredAdd(field: string, delta: number) {
  return {
    $max: [0, { $add: [{ $ifNull: [`$${field}`, 0] }, delta] }],
  }
}

/** Adjust usage for a media kind (upsert). Counters never go below 0. */
export async function adjustSiteMediaUsage(
  siteId: string,
  kind: SiteMediaKind,
  delta: { bytes: number; count?: number },
): Promise<void> {
  const bytes = Number.isFinite(delta.bytes) ? delta.bytes : 0
  const count =
    delta.count != null && Number.isFinite(delta.count) ? delta.count : 0
  if (bytes === 0 && count === 0) return

  const now = new Date()
  const $set: Record<string, unknown> = {
    siteId: { $ifNull: ['$siteId', siteId] },
    createdAt: { $ifNull: ['$createdAt', now] },
    updatedAt: now,
  }
  if (bytes !== 0) {
    $set.usedBytes = flooredAdd('usedBytes', bytes)
    $set[KIND_BYTES_FIELD[kind]] = flooredAdd(KIND_BYTES_FIELD[kind], bytes)
  }
  if (count !== 0) {
    $set[KIND_COUNT_FIELD[kind]] = flooredAdd(KIND_COUNT_FIELD[kind], count)
  }

  const collection = getDb().collection('site_media_usage')
  try {
    await collection.updateOne({ siteId }, [{ $set }], { upsert: true })
  } catch (error: any) {
    if (error?.code !== 11000) throw error
    await collection.updateOne({ siteId }, [{ $set }])
  }
}

export async function getSiteMediaUsage(
  siteId: string,
): Promise<SiteMediaUsage> {
  const [plan, doc] = await Promise.all([
    resolveSitePlanId(siteId),
    getDb().collection('site_media_usage').findOne({ siteId }),
  ])
  return {
    plan,
    limitBytes: PLAN_MEDIA_QUOTA_BYTES[plan],
    ...countersFromDoc(doc as Record<string, unknown> | null),
  }
}

/** Throws 413 when used + additionalBytes would exceed the plan limit. */
export async function assertMediaQuota(
  siteId: string,
  additionalBytes: number,
): Promise<void> {
  const usage = await getSiteMediaUsage(siteId)
  if (usage.usedBytes + additionalBytes <= usage.limitBytes) {
    return
  }

  throw serviceError(
    'Storage full for this plan. Upgrade or delete media to free space.',
    413,
  )
}

/** Throws 403 unless the site plan is litePlus or higher. */
export async function assertVideoUploadAllowed(siteId: string): Promise<void> {
  const plan = await resolveSitePlanId(siteId)
  if ((VIDEO_UPLOAD_PLAN_IDS as readonly string[]).includes(plan)) return

  throw serviceError(await videoUploadPlanMessage(siteId), 403)
}

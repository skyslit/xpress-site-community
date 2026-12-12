import type { Document } from 'mongodb'
import { getDb } from '../../db'
import { InstagramError, instagramAccountFilter } from './account-filter'

type TrackerTrendPercentages = {
  visitRate: string
  cartRate: string
  orderRate: string
}

const MAX_BATCH_POST_IDS = 100
const MAX_LINKED_PRODUCTS = 8
const MAX_CUSTOM_KEYWORDS = 3
const DEFAULT_TRIGGER_KEYWORDS = ['link', 'price'] as const

function readTrackerMetric(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0
}

function formatTrendPct(numerator: number, denominator: number): string {
  if (denominator <= 0) return '0%'
  return `${Math.round((numerator / denominator) * 100)}%`
}

function attachTrackerTrendPercentages(
  tracker: Document,
): Document & { trendPercentages: TrackerTrendPercentages } {
  const linkRequests = readTrackerMetric(tracker.linkRequests)
  const uniqueVisits = readTrackerMetric(tracker.uniqueVisits)
  const uniqueCartInteractions = readTrackerMetric(tracker.uniqueCartInteractions)
  const totalOrdersPlaced = readTrackerMetric(tracker.totalOrdersPlaced)

  return {
    ...tracker,
    trendPercentages: {
      visitRate: formatTrendPct(uniqueVisits, linkRequests),
      cartRate: formatTrendPct(uniqueCartInteractions, uniqueVisits),
      orderRate: formatTrendPct(totalOrdersPlaced, uniqueCartInteractions),
    },
  }
}

function normalizeCustomTriggerKeywords(raw: unknown): string[] | null {
  if (raw === undefined) return null
  if (!Array.isArray(raw)) return null
  const seen = new Set<string>()
  const normalized: string[] = []
  for (const item of raw) {
    if (typeof item !== 'string') continue
    const keyword = item.trim().toLowerCase()
    if (!keyword || seen.has(keyword)) continue
    if ((DEFAULT_TRIGGER_KEYWORDS as readonly string[]).includes(keyword)) continue
    seen.add(keyword)
    normalized.push(keyword)
    if (normalized.length >= MAX_CUSTOM_KEYWORDS) break
  }
  return normalized
}

function uniqueStrings(raw: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of raw) {
    if (typeof id !== 'string') continue
    const trimmed = id.trim()
    if (!trimmed || seen.has(trimmed)) continue
    seen.add(trimmed)
    out.push(trimmed)
  }
  return out
}

export async function getPostTracker(siteId: string, profileId: string, postId: string) {
  const tracker = await getDb()
    .collection('instagram-post-trackers')
    .findOne({ siteId, profileId, postId })

  if (!tracker) {
    throw new InstagramError('Tracker not found', 404)
  }

  return { tracker: attachTrackerTrendPercentages(tracker) }
}

export async function getPostTrackersBatch(
  siteId: string,
  profileId: string,
  postIds: string[],
) {
  const unique = uniqueStrings(postIds).slice(0, MAX_BATCH_POST_IDS)
  if (unique.length === 0) return { trackers: {} as Record<string, Document> }

  const docs = await getDb()
    .collection('instagram-post-trackers')
    .find({ siteId, profileId, postId: { $in: unique } })
    .toArray()

  const trackers: Record<string, Document> = {}
  for (const doc of docs) {
    const postId = typeof doc.postId === 'string' ? doc.postId : String(doc.postId ?? '')
    if (!postId) continue
    trackers[postId] = attachTrackerTrendPercentages(doc)
  }
  return { trackers }
}

export async function linkProductsToTrack(opts: {
  siteId: string
  profileId: string
  postId: string
  postType?: string
  productIdsToLink: string[]
  /** When true, productIdsToLink replaces the current set. Default merges (additive). */
  replace?: boolean
}) {
  const { siteId, profileId, postId, postType, replace } = opts
  const productIdsToLink = uniqueStrings(opts.productIdsToLink ?? [])
  if (productIdsToLink.length > MAX_LINKED_PRODUCTS) {
    throw new InstagramError(
      `You can link up to ${MAX_LINKED_PRODUCTS} products`,
      400,
    )
  }

  const connectedAccount = await getDb()
    .collection('connected-accounts')
    .findOne(instagramAccountFilter(siteId, profileId))

  if (!connectedAccount) {
    throw new InstagramError('Connected account not found', 404)
  }

  const collection = getDb().collection('instagram-post-trackers')
  const tracker = await collection.findOne({ siteId, profileId, postId })

  if (!tracker) {
    // No-op: skip creating a tracker with no products linked.
    if (productIdsToLink.length === 0) {
      return { success: true as const }
    }
    await collection.insertOne({
      instagramUserId: connectedAccount.instagramUserId,
      siteId,
      profileId,
      postId,
      postType,
      productIdsToLink,
      customTriggerKeywords: [],
      createdAt: new Date(),
      updatedAt: new Date(),
      enabled: true,
      linkRequests: 0,
      uniqueVisits: 0,
      uniqueCartInteractions: 0,
      totalOrdersPlaced: 0,
      totalOrderValue: 0,
    })
    return { success: true as const }
  }

  const existing = Array.isArray(tracker.productIdsToLink)
    ? (tracker.productIdsToLink as string[])
    : []
  const nextIds = replace
    ? productIdsToLink
    : [...existing, ...productIdsToLink.filter((id) => !existing.includes(id))]

  if (nextIds.length > MAX_LINKED_PRODUCTS) {
    throw new InstagramError(
      `You can link up to ${MAX_LINKED_PRODUCTS} products`,
      400,
    )
  }

  await collection.updateOne(
    { _id: tracker._id },
    { $set: { productIdsToLink: nextIds, updatedAt: new Date() } },
  )

  return { success: true as const }
}

export async function unlinkProductsFromTrack(opts: {
  siteId: string
  profileId: string
  postId: string
  productId?: string | null
  unlinkAll?: boolean
}) {
  const { siteId, profileId, postId, productId, unlinkAll } = opts
  if (unlinkAll && productId) {
    throw new InstagramError('Use either productId or unlinkAll, not both', 400)
  }
  if (!unlinkAll && !productId) {
    throw new InstagramError('productId or unlinkAll=true is required', 400)
  }

  const collection = getDb().collection('instagram-post-trackers')
  const filter = { siteId, profileId, postId }

  if (unlinkAll) {
    await collection.updateOne(filter, {
      $set: { productIdsToLink: [], updatedAt: new Date() },
    })
    return { success: true as const, unlinkedAll: true as const }
  }

  await collection.updateOne(filter, {
    $pull: { productIdsToLink: productId } as any,
    $set: { updatedAt: new Date() },
  })
  return { success: true as const }
}

export async function patchPostTracker(opts: {
  siteId: string
  profileId: string
  postId: string
  enabled?: boolean
  customTriggerKeywords?: unknown
}) {
  const { siteId, profileId, postId, enabled } = opts
  const customTriggerKeywords = normalizeCustomTriggerKeywords(opts.customTriggerKeywords)
  const updates: Record<string, unknown> = { updatedAt: new Date() }

  if (typeof enabled === 'boolean') updates.enabled = enabled
  if (customTriggerKeywords !== null) updates.customTriggerKeywords = customTriggerKeywords

  if (Object.keys(updates).length === 1) {
    throw new InstagramError(
      'At least one of enabled or customTriggerKeywords is required',
      400,
    )
  }

  const result = await getDb()
    .collection('instagram-post-trackers')
    .updateOne({ siteId, profileId, postId }, { $set: updates })

  if (result.matchedCount === 0) {
    throw new InstagramError('Tracker not found', 404)
  }

  return {
    success: true as const,
    ...(typeof enabled === 'boolean' ? { enabled } : {}),
    ...(customTriggerKeywords !== null ? { customTriggerKeywords } : {}),
  }
}

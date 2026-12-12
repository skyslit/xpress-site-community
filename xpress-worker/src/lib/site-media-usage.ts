import { getDb } from '../core/db'

type SiteMediaKind = 'images' | 'videos' | 'reviews'

type MediaUsageCounters = {
  usedBytes: number
  imagesBytes: number
  imagesCount: number
  videosBytes: number
  videosCount: number
  reviewsBytes: number
  reviewsCount: number
}

const KIND_BYTES_FIELD = {
  images: 'imagesBytes',
  videos: 'videosBytes',
  reviews: 'reviewsBytes',
} as const

const KIND_COUNT_FIELD = {
  images: 'imagesCount',
  videos: 'videosCount',
  reviews: 'reviewsCount',
} as const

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

/** Live sums from source collections — used only by sync. */
async function computeSiteMediaCounters(
  siteId: string,
): Promise<MediaUsageCounters> {
  const db = getDb()
  const [storageRows, videoRows, reviewRows] = await Promise.all([
    db
      .collection('storage')
      .aggregate<{ bytes: number; count: number }>([
        { $match: { siteId } },
        {
          $group: {
            _id: null,
            bytes: { $sum: { $ifNull: ['$bytes', 0] } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    db
      .collection('videos')
      .aggregate<{ bytes: number; count: number }>([
        { $match: { siteId } },
        {
          $group: {
            _id: null,
            bytes: { $sum: { $ifNull: ['$totalBytes', 0] } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
    db
      .collection('product_reviews')
      .aggregate<{ bytes: number; count: number }>([
        { $match: { siteId } },
        { $unwind: { path: '$media', preserveNullAndEmptyArrays: false } },
        {
          $group: {
            _id: null,
            bytes: { $sum: { $ifNull: ['$media.bytes', 0] } },
            count: { $sum: 1 },
          },
        },
      ])
      .toArray(),
  ])

  const imagesBytes = storageRows[0]?.bytes ?? 0
  const imagesCount = storageRows[0]?.count ?? 0
  const videosBytes = videoRows[0]?.bytes ?? 0
  const videosCount = videoRows[0]?.count ?? 0
  const reviewsBytes = reviewRows[0]?.bytes ?? 0
  const reviewsCount = reviewRows[0]?.count ?? 0

  return {
    imagesBytes,
    imagesCount,
    videosBytes,
    videosCount,
    reviewsBytes,
    reviewsCount,
    usedBytes: imagesBytes + videosBytes + reviewsBytes,
  }
}

/** Recompute counters from source collections and overwrite the doc. */
export async function syncSiteMediaUsage(
  siteIds: string[],
): Promise<Array<{ siteId: string } & MediaUsageCounters>> {
  const synced: Array<{ siteId: string } & MediaUsageCounters> = []
  const collection = getDb().collection('site_media_usage')

  for (const siteId of siteIds) {
    const counters = await computeSiteMediaCounters(siteId)
    const now = new Date()
    await collection.updateOne(
      { siteId },
      {
        $set: { ...counters, lastSyncedAt: now },
        $setOnInsert: { siteId, createdAt: now, updatedAt: now },
      },
      { upsert: true },
    )
    synced.push({ siteId, ...counters })
  }

  return synced
}

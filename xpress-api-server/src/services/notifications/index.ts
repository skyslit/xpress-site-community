import { getDb } from '../../db'
import type { LastUserCheckedQuery, ListNotificationsQuery } from './schemas'

const NOTIFICATIONS_COLLECTION = 'notifications'
const LAST_CHECKED_COLLECTION = 'notification_last_user_checked'

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string') return value
  return null
}

function serializeNotification(item: Record<string, unknown>) {
  return {
    _id: String(item._id),
    siteId: item.siteId,
    title: item.title ?? '',
    message: item.message ?? '',
    cardType: item.cardType ?? 'default',
    action: item.action ?? null,
    notificationKey: item.notificationKey ?? null,
    expiryAt: toIso(item.expiryAt),
    payload: item.payload ?? null,
    lastUpdatedAt: toIso(item.lastUpdatedAt),
  }
}

export async function listNotifications(query: ListNotificationsQuery) {
  const { siteId, page, limit } = query
  const db = getDb()
  const collection = db.collection(NOTIFICATIONS_COLLECTION)
  const now = new Date()

  const filter = {
    siteId,
    $or: [
      { expiryAt: null },
      { expiryAt: { $exists: false } },
      { expiryAt: { $gt: now } },
    ],
  }

  const skip = (page - 1) * limit

  const [notifications, totalCount] = await Promise.all([
    collection.find(filter).sort({ lastUpdatedAt: -1 }).skip(skip).limit(limit).toArray(),
    collection.countDocuments(filter),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit))

  return {
    notifications: notifications.map((item) =>
      serializeNotification(item as Record<string, unknown>),
    ),
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasMore: page < totalPages,
    },
  }
}

export async function getLastUserChecked(query: LastUserCheckedQuery & { userId: string }) {
  const db = getDb()
  const doc = await db.collection(LAST_CHECKED_COLLECTION).findOne({
    siteId: query.siteId,
    userId: query.userId,
  })

  return {
    lastUserChecked: toIso(doc?.lastUserChecked) ?? new Date(0).toISOString(),
  }
}

export async function markLastUserChecked(query: LastUserCheckedQuery & { userId: string }) {
  const db = getDb()
  const lastUserChecked = new Date()

  await db.collection(LAST_CHECKED_COLLECTION).updateOne(
    {
      siteId: query.siteId,
      userId: query.userId,
    },
    {
      $set: { lastUserChecked },
    },
    { upsert: true },
  )

  return { lastUserChecked: lastUserChecked.toISOString() }
}

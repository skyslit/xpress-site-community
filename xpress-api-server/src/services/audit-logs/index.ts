import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { getDb } from '../../db'

/**
 * Audit logs: who changed what on a site, and when. Written by the audit middleware after each
 * successful write, read by site owners on Settings → Audit Logs.
 * Indexes are created by xpress-site-app/database-setup.
 */
export const AUDIT_LOG_COLLECTION = 'audit_logs'
export const AUDIT_LOG_MAX_LIMIT = 100

export type AuditActor =
  | { type: 'user'; userId: string; email: string | null; name: string | null }
  | { type: 'api_key'; apiKeyId: string; userId: string | null }

export type AuditLogInput = {
  siteId: string
  actor: AuditActor
  action: string
  resourceType: string
  resourceId: string | null
  resourceLabel: string | null
  details: Record<string, unknown>
  changedFields: string[]
  request: { method: string; path: string; statusCode: number; userAgent: string | null }
}

export async function recordAuditLog(entry: AuditLogInput) {
  const coll = getDb().collection(AUDIT_LOG_COLLECTION)
  let resourceLabel = entry.resourceLabel
  // Deletes and some updates don't return the item: reuse the name it was last logged with.
  if (!resourceLabel && entry.resourceId) {
    const previous = await coll.findOne(
      {
        siteId: entry.siteId,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        resourceLabel: { $type: 'string' },
      },
      { sort: { createdAt: -1 }, projection: { resourceLabel: 1 } },
    )
    resourceLabel = typeof previous?.resourceLabel === 'string' ? previous.resourceLabel : null
  }
  await coll.insertOne({ ...entry, resourceLabel, createdAt: new Date() })
}

const objectIdString = z.string().regex(/^[a-fA-F0-9]{24}$/, 'must be an id')

export const listAuditLogsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(AUDIT_LOG_MAX_LIMIT).default(25),
    resourceType: z.string().trim().min(1).max(50).optional(),
    resourceId: z.string().trim().min(1).max(200).optional(),
    action: z.string().trim().min(1).max(50).optional(),
    actorType: z.enum(['user', 'api_key']).optional(),
    /** A user id or an API key id. */
    actorId: objectIdString.optional(),
    from: z.iso.datetime({ offset: true }).optional(),
    to: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((q) => !q.from || !q.to || new Date(q.from) <= new Date(q.to), {
    message: 'from must be before to',
    path: ['from'],
  })

export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>

type Doc = Record<string, any>

async function apiKeysById(siteId: string, ids: string[]) {
  const valid = [...new Set(ids)].filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id))
  if (valid.length === 0) return new Map<string, Doc>()
  const keys = await getDb()
    .collection('site_api_keys')
    .find({ _id: { $in: valid }, siteId: new ObjectId(siteId) }, { projection: { description: 1, keyPreview: 1, revokedAt: 1 } })
    .toArray()
  return new Map(keys.map((key) => [String(key._id), key]))
}

function toApiKeySummary(id: string, key: Doc | undefined) {
  return {
    id,
    description: key?.description || null,
    keyPreview: key?.keyPreview || null,
    revoked: Boolean(key?.revokedAt),
  }
}

function toAuditLog(doc: Doc, keys: Map<string, Doc>) {
  const actor = doc.actor ?? {}
  return {
    id: String(doc._id),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : null,
    actor:
      actor.type === 'api_key'
        ? { type: 'api_key' as const, apiKey: toApiKeySummary(actor.apiKeyId, keys.get(actor.apiKeyId)) }
        : { type: 'user' as const, userId: actor.userId ?? null, email: actor.email ?? null, name: actor.name ?? null },
    action: doc.action,
    resourceType: doc.resourceType,
    resourceId: doc.resourceId ?? null,
    resourceLabel: doc.resourceLabel ?? null,
    details: doc.details ?? {},
    changedFields: doc.changedFields ?? [],
    request: { method: doc.request?.method ?? null, path: doc.request?.path ?? null },
  }
}

export async function listAuditLogs(siteId: string, query: ListAuditLogsQuery) {
  const filter: Doc = { siteId }
  if (query.resourceType) filter.resourceType = query.resourceType
  if (query.resourceId) filter.resourceId = query.resourceId
  if (query.action) filter.action = query.action
  if (query.actorType) filter['actor.type'] = query.actorType
  if (query.actorId) {
    filter.$or = [{ 'actor.userId': query.actorId, 'actor.type': 'user' }, { 'actor.apiKeyId': query.actorId }]
  }
  if (query.from || query.to) {
    filter.createdAt = {
      ...(query.from ? { $gte: new Date(query.from) } : {}),
      ...(query.to ? { $lte: new Date(query.to) } : {}),
    }
  }

  const coll = getDb().collection(AUDIT_LOG_COLLECTION)
  const [totalCount, docs] = await Promise.all([
    coll.countDocuments(filter),
    coll
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
  ])

  const keys = await apiKeysById(
    siteId,
    docs.filter((doc) => doc.actor?.type === 'api_key').map((doc) => String(doc.actor.apiKeyId)),
  )
  const totalPages = Math.ceil(totalCount / query.limit)
  return {
    logs: docs.map((doc) => toAuditLog(doc, keys)),
    pagination: {
      page: query.page,
      limit: query.limit,
      totalCount,
      totalPages,
      hasNextPage: query.page < totalPages,
    },
  }
}

// ---- One resource's history (order and product pages, infinite scroll) ----

/** Resource types whose history can be shown on their own page, and the site role needed to see it. */
export const RESOURCE_ACTIVITY_ROLES = { order: 'orders', product: 'products' } as const
export type ActivityResourceType = keyof typeof RESOURCE_ACTIVITY_ROLES

export const listResourceActivityQuerySchema = z.object({
  resourceType: z.enum(Object.keys(RESOURCE_ACTIVITY_ROLES) as [ActivityResourceType, ...ActivityResourceType[]]),
  resourceId: objectIdString,
  limit: z.coerce.number().int().min(1).max(50).default(20),
  /** nextCursor from the previous page. */
  cursor: z
    .string()
    .regex(/^\d{1,15}_[a-fA-F0-9]{24}$/, 'is not a valid cursor')
    .optional(),
})

export type ListResourceActivityQuery = z.infer<typeof listResourceActivityQuerySchema>

/**
 * Newest first. The cursor is the last entry's time and id, so entries added while someone is
 * scrolling don't shift later pages.
 */
export async function listResourceActivity(siteId: string, query: ListResourceActivityQuery) {
  const filter: Doc = { siteId, resourceType: query.resourceType, resourceId: query.resourceId }
  if (query.cursor) {
    const [time, id] = query.cursor.split('_')
    const createdAt = new Date(Number(time))
    filter.$or = [{ createdAt: { $lt: createdAt } }, { createdAt, _id: { $lt: new ObjectId(id) } }]
  }

  const docs = await getDb()
    .collection(AUDIT_LOG_COLLECTION)
    .find(filter)
    .sort({ createdAt: -1, _id: -1 })
    .limit(query.limit + 1)
    .toArray()

  const page = docs.slice(0, query.limit)
  const last = page[page.length - 1]
  const keys = await apiKeysById(
    siteId,
    page.filter((doc) => doc.actor?.type === 'api_key').map((doc) => String(doc.actor.apiKeyId)),
  )
  return {
    logs: page.map((doc) => toAuditLog(doc, keys)),
    nextCursor: docs.length > query.limit && last ? `${(last.createdAt as Date).getTime()}_${String(last._id)}` : null,
  }
}

/** Values for the filter dropdowns: who has made changes on the site, and what can be filtered. */
export async function getAuditLogFilters(siteId: string) {
  const coll = getDb().collection(AUDIT_LOG_COLLECTION)
  const [resourceTypes, actions, actors] = await Promise.all([
    coll.distinct('resourceType', { siteId }),
    coll.distinct('action', { siteId }),
    coll.aggregate([
      { $match: { siteId } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: { type: '$actor.type', userId: '$actor.userId', apiKeyId: '$actor.apiKeyId' },
          email: { $first: '$actor.email' },
          name: { $first: '$actor.name' },
          lastSeenAt: { $first: '$createdAt' },
        },
      },
      { $sort: { lastSeenAt: -1 } },
      { $limit: 200 },
    ]).toArray(),
  ])

  const keys = await apiKeysById(
    siteId,
    actors.filter((actor) => actor._id.type === 'api_key').map((actor) => String(actor._id.apiKeyId)),
  )

  return {
    resourceTypes: (resourceTypes as string[]).sort(),
    actions: (actions as string[]).sort(),
    actors: actors.map((actor) =>
      actor._id.type === 'api_key'
        ? { type: 'api_key' as const, id: String(actor._id.apiKeyId), apiKey: toApiKeySummary(String(actor._id.apiKeyId), keys.get(String(actor._id.apiKeyId))) }
        : { type: 'user' as const, id: String(actor._id.userId), email: actor.email ?? null, name: actor.name ?? null },
    ),
  }
}

import type express from 'express'
import { ObjectId } from 'mongodb'
import { getDb } from '../db'
import { recordAuditLog, type AuditActor } from '../services/audit-logs'
import { describeRoute, normalizeRoutePath } from '../services/audit-logs/rules'

/**
 * Records an audit log entry for every successful write (POST, PUT, PATCH, DELETE) made by a
 * signed-in user or an API key on a site. Mounted once, before the routers, so new routes are
 * covered without extra code; services/audit-logs/rules.ts names what each route changes.
 *
 * Only field names are stored for request bodies, plus the values of a short list of
 * non-sensitive fields (DETAIL_FIELDS), so secrets such as payment credentials never end up in
 * the log. Writing the entry never delays or fails the request.
 */

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/** Fields whose values are worth showing in the log. Everything else is recorded by name only. */
const DETAIL_FIELDS = new Set([
  'status', 'paymentStatus', 'courier', 'trackingId',
  'name', 'title', 'slug', 'code', 'domain', 'email', 'role', 'roles',
  'price', 'compareAtPrice', 'originalPrice', 'stockCount', 'inStock',
  'isLive', 'live', 'enabled', 'isActive', 'isFeatured', 'unpublished',
  'productId', 'productIds', 'categoryId', 'collectionId', 'orderId', 'reviewId',
])

const SITE_ID_KEYS = ['siteId', 'site_id', 'site']
const MAX_FIELDS = 50
const MAX_STRING = 200
const MAX_ARRAY = 20

type AccessResult = {
  tokenPayload?: {
    userId?: string
    email?: string
    firstName?: string
    lastName?: string
    siteAccesses?: Array<{ siteId: string }>
  } | null
  apiKeyPayload?: { keyId: string; siteId: string; createdByUserId: string } | null
  /** Set by the cloud build's defense package when a connected app's OAuth token was used. */
  oauthPayload?: { userId: string; email: string | null; userName: string | null; clientName: string } | null
}

type Bag = Record<string, unknown>

const asBag = (value: unknown): Bag =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Bag) : {}

function firstSiteId(...sources: Bag[]): string | null {
  for (const source of sources) {
    for (const key of SITE_ID_KEYS) {
      const value = source[key]
      if (typeof value === 'string' && ObjectId.isValid(value) && value.length === 24) return value
    }
  }
  return null
}

function safeValue(value: unknown): unknown {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value
  if (typeof value === 'string') return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value
  if (Array.isArray(value)) {
    const items = value.filter((item) => ['string', 'number', 'boolean'].includes(typeof item))
    return items.slice(0, MAX_ARRAY).map(safeValue)
  }
  return undefined
}

function pickDetails(...sources: Bag[]): Bag {
  const details: Bag = {}
  const visit = (source: Bag, depth: number) => {
    for (const [key, value] of Object.entries(source)) {
      // Look one level into objects such as { tracking: { courier, trackingId } }.
      if (depth === 0 && value && typeof value === 'object' && !Array.isArray(value)) {
        visit(value as Bag, 1)
        continue
      }
      if (!DETAIL_FIELDS.has(key) || key in details) continue
      const safe = safeValue(value)
      if (safe !== undefined) details[key] = safe
    }
  }
  for (const source of sources) visit(source, 0)
  return details
}

function changedFields(body: Bag): string[] {
  return Object.keys(body)
    .filter((key) => !SITE_ID_KEYS.includes(key) && !key.startsWith('_'))
    .slice(0, MAX_FIELDS)
}

const LABEL_KEYS = ['orderNumber', 'name', 'title', 'label', 'code', 'domain', 'email', 'description']
const ID_KEYS = ['id', '_id']

/** Looks for the changed object in a JSON response: the body itself, `data`, or a single nested object. */
function responseObjects(body: unknown): Bag[] {
  const root = asBag(body)
  const candidates = [asBag(root.data), root]
  for (const value of Object.values(root)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) candidates.push(value as Bag)
  }
  return candidates
}

function readString(sources: Bag[], keys: string[]): string | null {
  for (const source of sources) {
    for (const key of keys) {
      const value = source[key]
      if (typeof value === 'string' && value.trim()) return value.trim().slice(0, MAX_STRING)
      if (value instanceof ObjectId) return value.toHexString()
    }
  }
  return null
}

function resolveResourceId(
  rule: ReturnType<typeof describeRoute>,
  params: Bag,
  body: Bag,
  query: Bag,
  response: Bag[],
): string | null {
  if (rule.resourceId) return rule.resourceId
  if (rule.idFrom?.param) return readString([params], [rule.idFrom.param])
  if (rule.idFrom?.field) return readString([body, query], [rule.idFrom.field])
  const paramId = Object.entries(params).find(([key]) => !SITE_ID_KEYS.includes(key))?.[1]
  if (typeof paramId === 'string' && paramId) return paramId
  return readString(response, ID_KEYS)
}

function actorFor(access: AccessResult): AuditActor | null {
  if (access.apiKeyPayload?.keyId) {
    return { type: 'api_key', apiKeyId: access.apiKeyPayload.keyId, userId: access.apiKeyPayload.createdByUserId ?? null }
  }
  if (access.oauthPayload?.userId) {
    // A connected app acts for the merchant who connected it, so it is logged as them, naming the app.
    const oauth = access.oauthPayload
    const who = oauth.userName || oauth.email || 'Merchant'
    return { type: 'user', userId: oauth.userId, email: oauth.email ?? null, name: `${who} (via ${oauth.clientName})` }
  }
  const token = access.tokenPayload
  if (!token?.userId) return null
  const name = [token.firstName, token.lastName].filter(Boolean).join(' ').trim()
  return { type: 'user', userId: token.userId, email: token.email ?? null, name: name || null }
}

/**
 * Guards against writing to another site's log: some routes only require a signed-in user, so
 * the site id in the request has not necessarily been checked against the user's access.
 */
async function actorBelongsToSite(access: AccessResult, actor: AuditActor, siteId: string): Promise<boolean> {
  if (actor.type === 'api_key') return access.apiKeyPayload?.siteId === siteId
  if (access.tokenPayload?.siteAccesses?.some((entry) => entry.siteId === siteId)) return true
  const db = getDb()
  const [role, site] = await Promise.all([
    db.collection('site_user_roles').findOne({ userId: actor.userId, siteId }, { projection: { _id: 1 } }),
    db.collection('sites').findOne({ _id: new ObjectId(siteId), 'access.userId': actor.userId }, { projection: { _id: 1 } }),
  ])
  return Boolean(role || site)
}

export const auditLogMiddleware: express.RequestHandler = (req, res, next) => {
  if (!WRITE_METHODS.has(req.method)) return next()

  let responseBody: unknown
  const json = res.json.bind(res)
  res.json = (body: unknown) => {
    responseBody = body
    return json(body)
  }

  res.on('finish', () => {
    if (res.statusCode >= 400 || !req.route?.path) return
    const access = (req as unknown as { __xpressAccessResult?: AccessResult }).__xpressAccessResult
    if (!access) return
    const actor = actorFor(access)
    if (!actor) return

    const routePath = normalizeRoutePath(`${req.baseUrl}${String(req.route.path)}`)
    const rule = describeRoute(req.method, routePath)
    if (rule.skip) return

    const body = asBag(req.body)
    const query = asBag(req.query)
    const params = asBag(req.params)
    const siteId = access.apiKeyPayload?.siteId ?? firstSiteId(query, body, params)
    if (!siteId) return

    const response = responseObjects(responseBody)
    const resourceId = resolveResourceId(rule, params, body, query, response)
    const entry = {
      siteId,
      actor,
      action: rule.action,
      resourceType: rule.resourceType,
      resourceId,
      resourceLabel: rule.label ?? readString([...response, body], LABEL_KEYS),
      details: pickDetails(body, query, params),
      changedFields: changedFields(body),
      request: {
        method: req.method,
        path: routePath,
        statusCode: res.statusCode,
        userAgent: typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : null,
      },
    }

    void (async () => {
      if (!(await actorBelongsToSite(access, actor, siteId))) return
      await recordAuditLog(entry)
    })().catch((error) => console.error('Failed to record audit log', req.method, routePath, error))
  })

  next()
}

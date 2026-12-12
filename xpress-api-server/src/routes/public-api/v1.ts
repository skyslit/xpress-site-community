import express from 'express'
import { z } from 'zod'
import { xpressSecurity, type AccessControlRule } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  getPublicCategory,
  getPublicOrder,
  getPublicProduct,
  listCategoriesQuerySchema,
  listCategoryProductsQuerySchema,
  listOrdersQuerySchema,
  listProductsQuerySchema,
  listPublicCategories,
  listPublicCategoryProducts,
  listPublicOrders,
  listPublicProducts,
  PublicApiError,
} from '../../services/public-api'
import {
  addPublicCategoryProduct,
  createCategoryBody,
  createProductBody,
  createPublicCategory,
  createPublicProduct,
  deletePublicCategory,
  deletePublicProduct,
  parseBody,
  removePublicCategoryProduct,
  updateCategoryBody,
  updateOrderBody,
  updateProductBody,
  updatePublicCategory,
  updatePublicOrder,
  updatePublicProduct,
} from '../../services/public-api/writes'
import { listPublicSites, permissionsFromRoles, PUBLIC_SITE_PERMISSIONS } from '../../services/public-api/sites'

/**
 * Public, versioned API for site API keys (also accepts dashboard user tokens).
 * Mounted at /api/v1. Orders can be read and updated but never created. Documented in xpress-docs under /api.
 */
const router = express.Router()

type ErrorBody = { error: { code: string; message: string } }

function sendError(res: express.Response, status: number, code: string, message: string) {
  return res.status(status).json({ error: { code, message } } satisfies ErrorBody)
}

const STATUS_CODES: Record<number, string> = {
  400: 'invalid_request',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  429: 'rate_limited',
}

/** Like expressAuthMiddleware, but with this API's error shape. */
function requireAccess(requiredRoles: string[]): express.RequestHandler {
  return checkRules([{ urlPath: '*', access: 'authorized', requiredRoles, allowApiKey: true }])
}

/**
 * Runs checkAccess against `rules`. `urlFor` lets a route evaluate the rules against another URL,
 * such as one carrying the siteId an API key is bound to.
 */
function checkRules(
  rules: AccessControlRule[],
  urlFor: (req: express.Request) => string = (req) => req.originalUrl,
): express.RequestHandler {
  return async (req, res, next) => {
    try {
      const result = await xpressSecurity.acl.checkAccess(
        rules,
        { url: new URL(urlFor(req), 'http://localhost').toString(), headers: req.headers, method: req.method },
        req.body,
        req.body,
      )
      xpressSecurity.apiKeys.applyRateLimitHeaders(res, result)
      if (result.allowed) {
        ;(req as any).__xpressAccessResult = result
        return next()
      }
      const status = result.status || 401
      return sendError(res, status, STATUS_CODES[status] ?? 'forbidden', result.message || 'Unauthorized')
    } catch (error) {
      // checkAccess throws "Input not supported…" for malformed site/user ids in the request.
      if (error instanceof Error && error.message.startsWith('Input not supported')) {
        return sendError(res, 400, 'invalid_request', error.message)
      }
      console.error('Public API access check failed', error)
      return sendError(res, 500, 'internal_error', 'Something went wrong')
    }
  }
}

const requireProducts = requireAccess(['products'])
const requireOrders = requireAccess(['orders'])

function siteIdOf(req: express.Request): string {
  return siteIdQuerySchema.parse({ siteId: req.query.siteId }).siteId
}

function parseQuery<T extends z.ZodType>(schema: T, req: express.Request): z.infer<T> {
  const { siteId: _siteId, ...rest } = req.query
  const parsed = schema.safeParse(rest)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = issue?.path.join('.')
    throw new PublicApiError(400, 'invalid_request', field ? `${field}: ${issue.message}` : 'Invalid request')
  }
  return parsed.data
}

/** Wraps a handler so thrown PublicApiErrors become JSON errors and anything else a 500. */
function handle(fn: (req: express.Request) => Promise<unknown>, successStatus = 200): express.RequestHandler {
  return async (req, res) => {
    try {
      res.set('Cache-Control', 'no-store')
      const body = await fn(req)
      return res.status(successStatus).json(body)
    } catch (error) {
      if (error instanceof PublicApiError) {
        return sendError(res, error.status, error.code, error.message)
      }
      if (error instanceof z.ZodError) {
        return sendError(res, 400, 'invalid_request', error.issues[0]?.message ?? 'Invalid request')
      }
      console.error('Public API error', req.method, req.path, error)
      return sendError(res, 500, 'internal_error', 'Something went wrong')
    }
  }
}

const param = (req: express.Request, name: string) => String(req.params[name])

// ---- Sites ----

/**
 * GET /sites needs no siteId. An API key is bound to one site, so its request is checked as if it
 * named that site, which keeps the usual rate limit and last-used tracking. A user token lists
 * every site where the user can manage products or orders.
 */
const SITES_KEY_SITE = '__publicApiKeySiteId'

const requireSitesAccess: express.RequestHandler = async (req, res, next) => {
  const rawKey = xpressSecurity.apiKeys.extractApiKey(req.headers)
  if (!rawKey) {
    // allowApiKey here lets connected apps' OAuth tokens through; API keys never reach this branch.
    return checkRules([{ urlPath: '*', access: 'authenticated', allowApiKey: true }])(req, res, next)
  }
  try {
    const payload = await xpressSecurity.apiKeys.validateApiKey(rawKey)
    if (!payload) return sendError(res, 401, 'unauthorized', 'Invalid or expired API key')
    ;(req as any)[SITES_KEY_SITE] = payload.siteId
  } catch (error) {
    console.error('Public API key check failed', error)
    return sendError(res, 500, 'internal_error', 'Something went wrong')
  }
  return checkRules(
    [{ urlPath: '*', access: 'authorized', requiredRoles: [], allowApiKey: true }],
    (r) => `/api/v1/sites?siteId=${encodeURIComponent((r as any)[SITES_KEY_SITE])}`,
  )(req, res, next)
}

router.get('/sites', requireSitesAccess, handle(async (req) => {
  const access = (req as any).__xpressAccessResult
  if (access?.apiKeyPayload) {
    // A key passes every rule except owner-only ones, so it has all of the API's permissions.
    return listPublicSites([{ siteId: access.apiKeyPayload.siteId, permissions: [...PUBLIC_SITE_PERMISSIONS] }])
  }
  const oauth = access?.oauthPayload
  if (oauth) {
    // A connected app sees only the sites it was given, and only what both its scopes and the
    // user's current roles allow there.
    const accesses: Array<{ siteId: string; roles?: string[] }> = await xpressSecurity.acl.getSiteAccesses(String(oauth.userId))
    const granted = new Set<string>((oauth.siteIds ?? []).map(String))
    const scopes = new Set<string>((oauth.scopes ?? []).map(String))
    return listPublicSites(
      accesses
        .filter((entry) => granted.has(entry.siteId))
        .map((entry) => ({
          siteId: entry.siteId,
          permissions: permissionsFromRoles(entry.roles ?? []).filter((permission) => scopes.has(permission)),
        })),
    )
  }
  const userId = access?.tokenPayload?.userId
  if (!userId) throw new PublicApiError(401, 'unauthorized', 'Unauthorized')
  // Read fresh, as GET /sites/all does, so a role change shows at once.
  const accesses: Array<{ siteId: string; roles?: string[] }> = await xpressSecurity.acl.getSiteAccesses(String(userId))
  return listPublicSites(
    accesses.map((entry) => ({ siteId: entry.siteId, permissions: permissionsFromRoles(entry.roles ?? []) })),
  )
}))

// ---- Products ----

router.get('/products', requireProducts, handle(async (req) =>
  listPublicProducts(siteIdOf(req), parseQuery(listProductsQuerySchema, req)),
))

router.post('/products', requireProducts, handle(async (req) =>
  createPublicProduct(siteIdOf(req), parseBody(createProductBody, req.body)),
201))

router.get('/products/:productId', requireProducts, handle(async (req) =>
  getPublicProduct(siteIdOf(req), param(req, 'productId')),
))

router.patch('/products/:productId', requireProducts, handle(async (req) =>
  updatePublicProduct(siteIdOf(req), param(req, 'productId'), parseBody(updateProductBody, req.body)),
))

router.delete('/products/:productId', requireProducts, handle(async (req) =>
  deletePublicProduct(siteIdOf(req), param(req, 'productId')),
))

// ---- Categories ----

router.get('/categories', requireProducts, handle(async (req) =>
  listPublicCategories(siteIdOf(req), parseQuery(listCategoriesQuerySchema, req)),
))

router.post('/categories', requireProducts, handle(async (req) =>
  createPublicCategory(siteIdOf(req), parseBody(createCategoryBody, req.body)),
201))

router.get('/categories/:categoryId', requireProducts, handle(async (req) =>
  getPublicCategory(siteIdOf(req), param(req, 'categoryId')),
))

router.patch('/categories/:categoryId', requireProducts, handle(async (req) =>
  updatePublicCategory(siteIdOf(req), param(req, 'categoryId'), parseBody(updateCategoryBody, req.body)),
))

router.delete('/categories/:categoryId', requireProducts, handle(async (req) =>
  deletePublicCategory(siteIdOf(req), param(req, 'categoryId')),
))

router.get('/categories/:categoryId/products', requireProducts, handle(async (req) =>
  listPublicCategoryProducts(siteIdOf(req), param(req, 'categoryId'), parseQuery(listCategoryProductsQuerySchema, req)),
))

router.put('/categories/:categoryId/products/:productId', requireProducts, handle(async (req) =>
  addPublicCategoryProduct(siteIdOf(req), param(req, 'categoryId'), param(req, 'productId')),
))

router.delete('/categories/:categoryId/products/:productId', requireProducts, handle(async (req) =>
  removePublicCategoryProduct(siteIdOf(req), param(req, 'categoryId'), param(req, 'productId')),
))

// ---- Orders (no create) ----

router.get('/orders', requireOrders, handle(async (req) =>
  listPublicOrders(siteIdOf(req), parseQuery(listOrdersQuerySchema, req)),
))

router.get('/orders/:orderId', requireOrders, handle(async (req) =>
  getPublicOrder(siteIdOf(req), param(req, 'orderId')),
))

router.patch('/orders/:orderId', requireOrders, handle(async (req) =>
  updatePublicOrder(siteIdOf(req), param(req, 'orderId'), parseBody(updateOrderBody, req.body)),
))

router.use((_req, res) => sendError(res, 404, 'not_found', 'No such endpoint'))

/** Mounted after the router: catches errors raised earlier, such as malformed JSON bodies. */
export const publicApiErrorHandler: express.ErrorRequestHandler = (error, req, res, _next) => {
  const status = typeof error?.status === 'number' ? error.status : 500
  if (status === 400 && error?.type === 'entity.parse.failed') {
    return sendError(res, 400, 'invalid_request', 'Request body is not valid JSON')
  }
  if (status === 413) {
    return sendError(res, 413, 'invalid_request', 'Request body is too large')
  }
  console.error('Public API error', req.method, req.path, error)
  return sendError(res, 500, 'internal_error', 'Something went wrong')
}

export default router

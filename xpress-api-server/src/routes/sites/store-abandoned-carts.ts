import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getAbandonedCart,
  listAbandonedCarts,
} from '../../services/store-abandoned-carts'
import {
  cartIdParamSchema,
  listAbandonedCartsQuerySchema,
  siteIdQuerySchema,
} from '../../services/store-abandoned-carts/schemas'

const router = express.Router()

const requireOrdersAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders'] },
])

const requireOrdersOrDashboardAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders', 'dashboard'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseCartIdParam(req: express.Request): string | null {
  const parsed = cartIdParamSchema.safeParse({
    cartId: typeof req.params.cartId === 'string' ? req.params.cartId : '',
  })
  return parsed.success ? parsed.data.cartId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/abandoned-carts', requireOrdersOrDashboardAccess, async (req, res) => {
  try {
    const parsed = listAbandonedCartsQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      page: typeof req.query.page === 'string' ? req.query.page : '1',
      limit: typeof req.query.limit === 'string' ? req.query.limit : '20',
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
      })
    }

    const result = await listAbandonedCarts(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching abandoned carts:', error)
    return res.status(500).json({ error: 'Failed to fetch abandoned carts' })
  }
})

router.get('/abandoned-carts/:cartId', requireOrdersAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const cartId = parseCartIdParam(req)
    if (!siteId || !cartId) {
      return res.status(400).json({ error: 'Cart ID and Site ID are required' })
    }

    const result = await getAbandonedCart(siteId, cartId)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching abandoned cart:', error)
    return res.status(500).json({ error: 'Failed to fetch abandoned cart' })
  }
})

export default router

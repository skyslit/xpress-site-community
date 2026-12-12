import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getProductsByIds,
  listProductsForPicker,
  paginationQuerySchema,
  productsByIdsBodySchema,
} from '../../services/store-catalog'
import { siteIdQuerySchema } from '../../services/store-coupons/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products', 'orders'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseFullFlag(value: unknown): boolean {
  if (typeof value !== 'string') return false
  const normalized = value.trim().toLowerCase()
  return normalized === '1' || normalized === 'true' || normalized === 'yes'
}

router.get('/products', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const full = parseFullFlag(req.query.full)
    const pageParsed = paginationQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
    })
    if (!pageParsed.success) {
      return res.status(400).json({
        error: pageParsed.error.issues[0]?.message ?? 'Invalid pagination',
      })
    }

    const { page, limit } = pageParsed.data
    const search = typeof req.query.search === 'string' ? req.query.search : undefined

    const result = await listProductsForPicker(siteId, page, limit, search, full)
    return res.json(result)
  } catch (error) {
    console.error('Error listing products:', error)
    return res.status(500).json({ error: 'Failed to fetch products' })
  }
})

router.post('/products/by-ids', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = productsByIdsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({
        error: bodyResult.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const products = await getProductsByIds(siteId, bodyResult.data.productIds)
    return res.json({ products })
  } catch (error) {
    console.error('Error fetching products by ids:', error)
    return res.status(500).json({ error: 'Failed to load products' })
  }
})

export default router

import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  listPendingProductReviews,
  listPendingReviewsQuerySchema,
} from '../../services/store-product-reviews/list-pending-reviews'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders'] },
])

router.get('/reviews/pending', requireSiteAccess, async (req, res) => {
  try {
    const parsed = listPendingReviewsQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      page: typeof req.query.page === 'string' ? req.query.page : '1',
      limit: typeof req.query.limit === 'string' ? req.query.limit : '20',
      countOnly:
        typeof req.query.countOnly === 'string' ? req.query.countOnly : undefined,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
      })
    }

    const result = await listPendingProductReviews(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching pending product reviews:', error)
    return res.status(500).json({ error: 'Failed to fetch pending reviews' })
  }
})

export default router

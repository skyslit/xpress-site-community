import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  createCoupon,
  deleteCoupon,
  getCoupon,
  getCouponStats,
  listCoupons,
  updateCoupon,
} from '../../services/store-coupons'
import {
  couponIdParamSchema,
  siteIdQuerySchema,
} from '../../services/store-coupons/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseCouponIdParam(req: express.Request): string | null {
  const parsed = couponIdParamSchema.safeParse({
    couponId: typeof req.params.couponId === 'string' ? req.params.couponId : '',
  })
  return parsed.success ? parsed.data.couponId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/coupons', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const coupons = await listCoupons(siteId)
    return res.json({ coupons })
  } catch (error) {
    console.error('Error listing coupons:', error)
    return res.status(500).json({ error: 'Failed to list coupons' })
  }
})

router.post('/coupons', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const coupon = await createCoupon(siteId, req.body)
    return res.json({ success: true, coupon })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error creating coupon:', error)
    return res.status(500).json({ error: 'Failed to create coupon' })
  }
})

router.get('/coupons/:couponId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const couponId = parseCouponIdParam(req)
    if (!couponId) {
      return res.status(400).json({ error: 'Invalid coupon id' })
    }

    const coupon = await getCoupon(siteId, couponId)
    return res.json({ coupon })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching coupon:', error)
    return res.status(500).json({ error: 'Failed to load coupon' })
  }
})

router.patch('/coupons/:couponId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const couponId = parseCouponIdParam(req)
    if (!couponId) {
      return res.status(400).json({ error: 'Invalid coupon id' })
    }

    const coupon = await updateCoupon(siteId, couponId, req.body)
    return res.json({ success: true, coupon })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating coupon:', error)
    return res.status(500).json({ error: 'Failed to update coupon' })
  }
})

router.delete('/coupons/:couponId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const couponId = parseCouponIdParam(req)
    if (!couponId) {
      return res.status(400).json({ error: 'Invalid coupon id' })
    }

    await deleteCoupon(siteId, couponId)
    return res.json({ success: true })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error deleting coupon:', error)
    return res.status(500).json({ error: 'Failed to delete coupon' })
  }
})

router.get('/coupons/:couponId/stats', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const couponId = parseCouponIdParam(req)
    if (!couponId) {
      return res.status(400).json({ error: 'Invalid coupon id' })
    }

    const stats = await getCouponStats(siteId, couponId)
    return res.json({ stats })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching coupon stats:', error)
    return res.status(500).json({ error: 'Failed to load coupon stats' })
  }
})

export default router

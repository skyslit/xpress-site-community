import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getSiteAnalytics } from '../../services/site-analytics'
import { siteAnalyticsQuerySchema } from '../../services/site-analytics/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['dashboard'] },
])

router.get('/analytics', requireSiteAccess, async (req, res) => {
  try {
    const parsed = siteAnalyticsQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
      summaryOnly: req.query.summaryOnly,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
      })
    }

    const result = await getSiteAnalytics(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching analytics data:', error)
    return res.status(500).json({ error: 'Failed to fetch analytics data' })
  }
})

export default router

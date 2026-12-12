import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'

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

/** GET /api/sites/v1/purchased-domains?siteId= */
router.get('/purchased-domains', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const purchasedDomains = await getDb()
      .collection('purchased_domains')
      .find({ siteId })
      .toArray()

    return res.json({
      success: true,
      data: purchasedDomains,
    })
  } catch (error: any) {
    console.error('Error fetching purchased domains:', error)
    return res.status(500).json({
      error: 'Failed to fetch purchased domains',
      details: String(error?.message || error),
    })
  }
})

export default router

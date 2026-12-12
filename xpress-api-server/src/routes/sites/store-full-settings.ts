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

/** GET /api/sites/v1/store/full-store-settings?siteId= */
router.get('/full-store-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const doc = await getDb().collection('store-settings').findOne({ siteId })
    return res.json(doc)
  } catch (error) {
    console.error('Error fetching full store settings:', error)
    return res.status(500).json({ error: 'Failed to fetch full store settings' })
  }
})

export default router

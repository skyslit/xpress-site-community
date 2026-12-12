import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['owner'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

/** GET /api/sites/v1/payment?siteId= — customer doc for plan info (web-app /api/site/payment) */
router.get('/payment', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const customer = await getDb()
      .collection('customers')
      .findOne({ siteId }, { sort: { 'subscription.created_at': -1 } })

    return res.json(customer)
  } catch (error) {
    console.error('Error fetching site payment details:', error)
    return res.status(500).json({ error: 'Failed to fetch payment details' })
  }
})

export default router

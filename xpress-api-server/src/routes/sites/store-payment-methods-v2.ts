import express from 'express'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import { getCountryByCode } from '../../services/site-creation/countries'
import { listPaymentMethodCatalog } from '../../services/payment-methods-v2'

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

async function resolveSiteCountryCode(siteId: string): Promise<string> {
  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'meta.countryCode': 1 } },
    )
  return getCountryByCode(site?.meta?.countryCode).countryCode
}

router.get('/payment-methods-v2', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const countryCode = await resolveSiteCountryCode(siteId)
    console.log('countryCode', countryCode)
    const paymentMethods = await listPaymentMethodCatalog(countryCode)
    return res.json({ paymentMethods })
  } catch (error) {
    console.error('Error fetching payment methods v2:', error)
    return res.status(500).json({ error: 'Failed to fetch payment methods' })
  }
})

export default router

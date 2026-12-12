import express from 'express'
import { ObjectId } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getDb } from '../../db'

const router = express.Router()

const requireAuthenticatedUser = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authenticated' },
])

function getAccessContext(req: express.Request) {
  const payload = (req as any).__xpressAccessResult?.tokenPayload
  return {
    userId: payload?.userId as string | undefined,
    email: payload?.email as string | undefined,
  }
}

/** GET /api/sites/v1/all — owned + invited sites (via ACL / site_user_roles + legacy access[]). */
router.get('/all', requireAuthenticatedUser, async (req, res) => {
  try {
    const { userId } = getAccessContext(req)
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' })
    }

    const accesses = await xpressSecurity.acl.getSiteAccesses(userId)
    const objectIds = accesses
      .map((access) => access.siteId)
      .filter((siteId) => ObjectId.isValid(siteId) && siteId.length === 24)
      .map((siteId) => ObjectId.createFromHexString(siteId))

    const sites =
      objectIds.length === 0
        ? []
        : await getDb()
            .collection('sites')
            .find(
              { _id: { $in: objectIds }, isDeleted: { $ne: true } },
              {
                projection: {
                  _id: 1,
                  title: 1,
                  status: 1,
                  'site.meta.domains': 1,
                },
              },
            )
            .sort({ createdAt: -1 })
            .toArray()

    const siteIds = sites.map((site) => site._id.toString())
    const customers =
      siteIds.length === 0
        ? []
        : await getDb()
            .collection('customers')
            .find(
              {
                siteId: { $in: siteIds },
                'subscription.status': 'active',
              },
              {
                projection: {
                  siteId: 1,
                  'subscription.status': 1,
                },
              },
            )
            .toArray()

    const subscriptionMap = new Map<string, string>()
    customers.forEach((customer: any) => {
      subscriptionMap.set(customer.siteId, customer.subscription.status)
    })

    const rolesBySiteId = new Map(
      accesses.map((access) => [access.siteId, access.roles ?? []] as const),
    )

    const sitesWithSubscription = sites.map((site) => {
      const siteId = site._id.toString()
      return {
        ...site,
        roles: rolesBySiteId.get(siteId) ?? [],
        subscriptionStatus: subscriptionMap.get(siteId) || 'inactive',
      }
    })

    return res.json(sitesWithSubscription)
  } catch (error) {
    console.error('Error fetching sites:', error)
    return res.status(500).json({ error: 'Failed to fetch sites' })
  }
})

export default router

import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getTradePolicies, putTradePolicies } from '../../services/store-trade-policies'
import {
  putTradePoliciesBodySchema,
  siteIdQuerySchema,
} from '../../services/store-trade-policies/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function validationErrorMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

router.get('/trade-policies', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const tradePolicies = await getTradePolicies(siteId)
    return res.json({ tradePolicies })
  } catch (error) {
    console.error('Error fetching trade policies:', error)
    return res.status(500).json({ error: 'Failed to fetch trade settings' })
  }
})

router.put('/trade-policies', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putTradePoliciesBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putTradePolicies(siteId, bodyResult.data.tradePolicies)

    return res.json({
      success: true,
      message: 'Trade settings updated successfully',
      tradePolicies: result.tradePolicies,
      modifiedCount: result.modifiedCount,
    })
  } catch (error) {
    console.error('Error updating trade policies:', error)
    return res.status(500).json({ error: 'Failed to update trade settings' })
  }
})

export default router

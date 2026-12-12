import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getCheckoutSettings, putCheckoutSettings } from '../../services/store-checkout-settings'
import {
  putCheckoutSettingsBodySchema,
  siteIdQuerySchema,
} from '../../services/store-checkout-settings/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['design'] },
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

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/checkout-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const checkoutSettings = await getCheckoutSettings(siteId)
    return res.json({ checkoutSettings })
  } catch (error) {
    console.error('Error fetching checkout settings:', error)
    return res.status(500).json({ error: 'Failed to fetch checkout settings' })
  }
})

router.put('/checkout-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putCheckoutSettingsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putCheckoutSettings(siteId, bodyResult.data.checkoutSettings)

    return res.json({
      success: true,
      message: 'Checkout settings updated successfully',
      checkoutSettings: result.checkoutSettings,
      modifiedCount: result.modifiedCount,
    })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating checkout settings:', error)
    return res.status(500).json({ error: 'Failed to update checkout settings' })
  }
})

export default router

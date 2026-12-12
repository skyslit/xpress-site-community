import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getTaxSettings,
  putTaxSettings,
  TaxSettingsValidationError,
} from '../../services/store-tax-settings'
import {
  putTaxSettingsBodySchema,
  siteIdQuerySchema,
} from '../../services/store-tax-settings/schemas'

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

router.get('/tax-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const taxSettings = await getTaxSettings(siteId)
    return res.json({ taxSettings })
  } catch (error) {
    console.error('Error fetching tax settings:', error)
    return res.status(500).json({ error: 'Failed to fetch tax settings' })
  }
})

router.put('/tax-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putTaxSettingsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putTaxSettings(siteId, bodyResult.data.taxSettings)

    return res.json({
      success: true,
      message: 'Tax settings updated successfully',
      taxSettings: result.taxSettings,
      modifiedCount: result.modifiedCount,
    })
  } catch (error) {
    if (error instanceof TaxSettingsValidationError) {
      return res.status(400).json({ error: error.message, issues: error.issues })
    }
    console.error('Error updating tax settings:', error)
    return res.status(500).json({ error: 'Failed to update tax settings' })
  }
})

export default router

import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import { getDisplaySettings, putDisplaySettings } from '../../services/store-display-settings'
import { putDisplaySettingsBodySchema } from '../../services/store-display-settings/schemas'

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

router.get('/display-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const displaySettings = await getDisplaySettings(siteId)
    return res.json({ displaySettings })
  } catch (error) {
    console.error('Error fetching display settings:', error)
    return res.status(500).json({ error: 'Failed to fetch display settings' })
  }
})

router.put('/display-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putDisplaySettingsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putDisplaySettings(siteId, bodyResult.data.displaySettings)

    return res.json({
      success: true,
      message: 'Display settings updated successfully',
      displaySettings: result.displaySettings,
      modifiedCount: result.modifiedCount,
    })
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error updating display settings:', error)
    return res.status(500).json({ error: 'Failed to update display settings' })
  }
})

export default router

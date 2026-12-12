import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import { getProductSettings, putProductSettings } from '../../services/store-product-settings'
import { putProductSettingsBodySchema } from '../../services/store-product-settings/schemas'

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

router.get('/product-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const productSettings = await getProductSettings(siteId)
    return res.json({ productSettings })
  } catch (error) {
    console.error('Error fetching product settings:', error)
    return res.status(500).json({ error: 'Failed to fetch product settings' })
  }
})

router.put('/product-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putProductSettingsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putProductSettings(siteId, bodyResult.data.productSettings)

    return res.json({
      success: true,
      message: 'Product settings updated successfully',
      productSettings: result.productSettings,
      modifiedCount: result.modifiedCount,
    })
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && error.status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error updating product settings:', error)
    return res.status(500).json({ error: 'Failed to update product settings' })
  }
})

export default router

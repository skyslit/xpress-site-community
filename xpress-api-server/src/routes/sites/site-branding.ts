import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import { getBranding, putBranding } from '../../services/site-branding'
import {
  BrandingError,
  putBrandingBodySchema,
} from '../../services/site-branding/schemas'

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

router.get('/branding', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const branding = await getBranding(siteId)
    return res.json({ branding })
  } catch (error) {
    if (error instanceof BrandingError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching branding:', error)
    return res.status(500).json({ error: 'Failed to fetch branding' })
  }
})

router.put('/branding', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putBrandingBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const branding = await putBranding(siteId, bodyResult.data.branding)
    return res.json({ branding })
  } catch (error) {
    if (error instanceof BrandingError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating branding:', error)
    return res.status(500).json({ error: 'Failed to update branding' })
  }
})

export default router

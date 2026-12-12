import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getSocialLinks, putSocialLinks } from '../../services/site-social-links'
import {
  putSocialLinksBodySchema,
  siteIdQuerySchema,
  SocialLinksError,
} from '../../services/site-social-links/schemas'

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

router.get('/social-links', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const socialLinks = await getSocialLinks(siteId)
    return res.json({ socialLinks })
  } catch (error) {
    if (error instanceof SocialLinksError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching social links:', error)
    return res.status(500).json({ error: 'Failed to fetch social links' })
  }
})

router.put('/social-links', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putSocialLinksBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const socialLinks = await putSocialLinks(siteId, bodyResult.data.socialLinks)
    return res.json({ socialLinks })
  } catch (error) {
    if (error instanceof SocialLinksError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating social links:', error)
    return res.status(500).json({ error: 'Failed to update social links' })
  }
})

export default router

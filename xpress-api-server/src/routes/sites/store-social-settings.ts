import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import {
  getSocialSettings,
  getSocialSettingsDefaults,
  putSocialSettings,
  SocialSettingsError,
} from '../../services/store-social-settings'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['social'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

const putBodySchema = z.object({
  socialSettings: z.object({
    autoReplyDms: z.array(z.string()),
    autoReplyComments: z.array(z.string()),
  }),
})

router.get('/social-settings/defaults', requireSiteAccess, (_req, res) => {
  return res.json(getSocialSettingsDefaults())
})

router.get('/social-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'siteId is required' })
    }
    const result = await getSocialSettings(siteId)
    return res.json(result)
  } catch (error) {
    if (error instanceof SocialSettingsError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching social settings:', error)
    return res.status(500).json({ error: 'Failed to fetch social settings' })
  }
})

router.put('/social-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'siteId is required' })
    }
    const body = putBodySchema.safeParse(req.body)
    if (!body.success) {
      return res.status(400).json({ error: 'socialSettings object is required' })
    }
    const result = await putSocialSettings(siteId, body.data.socialSettings)
    return res.json(result)
  } catch (error) {
    if (error instanceof SocialSettingsError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating social settings:', error)
    return res.status(500).json({ error: 'Failed to update social settings' })
  }
})

export default router

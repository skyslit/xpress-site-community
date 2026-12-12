import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getAnnouncements, putAnnouncements } from '../../services/site-announcements'
import {
  AnnouncementsError,
  putAnnouncementsBodySchema,
  siteIdQuerySchema,
} from '../../services/site-announcements/schemas'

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

router.get('/announcements', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const announcements = await getAnnouncements(siteId)
    return res.json({ announcements })
  } catch (error) {
    if (error instanceof AnnouncementsError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching announcements:', error)
    return res.status(500).json({ error: 'Failed to fetch announcements' })
  }
})

router.put('/announcements', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putAnnouncementsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const announcements = await putAnnouncements(siteId, bodyResult.data.announcements)
    return res.json({ announcements })
  } catch (error) {
    if (error instanceof AnnouncementsError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating announcements:', error)
    return res.status(500).json({ error: 'Failed to update announcements' })
  }
})

export default router

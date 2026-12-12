import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getWhatsAppNumber, putWhatsAppNumber } from '../../services/site-whatsapp'
import {
  putWhatsAppBodySchema,
  siteIdQuerySchema,
} from '../../services/site-whatsapp/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['social'] },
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

router.get('/whatsapp', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const whatsapp = await getWhatsAppNumber(siteId)
    return res.json({ whatsapp })
  } catch (error) {
    console.error('Error fetching WhatsApp number:', error)
    return res.status(500).json({ error: 'Failed to fetch WhatsApp number' })
  }
})

router.put('/whatsapp', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putWhatsAppBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const whatsapp = await putWhatsAppNumber(siteId, bodyResult.data.whatsapp)
    return res.json({ whatsapp })
  } catch (error) {
    if (error instanceof Error && error.message === 'SITE_NOT_FOUND') {
      return res.status(404).json({ error: 'Site not found' })
    }
    console.error('Error updating WhatsApp number:', error)
    return res.status(500).json({ error: 'Failed to update WhatsApp number' })
  }
})

export default router

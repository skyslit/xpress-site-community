import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getWhatsAppWidget,
  putWhatsAppWidget,
} from '../../services/site-whatsapp-widget'
import {
  putWhatsAppWidgetBodySchema,
  siteIdQuerySchema,
  WhatsAppWidgetError,
} from '../../services/site-whatsapp-widget/schemas'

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

router.get('/whatsapp-widget', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const whatsappWidget = await getWhatsAppWidget(siteId)
    return res.json({ whatsappWidget })
  } catch (error) {
    if (error instanceof WhatsAppWidgetError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching WhatsApp widget:', error)
    return res.status(500).json({ error: 'Failed to fetch WhatsApp widget' })
  }
})

router.put('/whatsapp-widget', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putWhatsAppWidgetBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const whatsappWidget = await putWhatsAppWidget(siteId, bodyResult.data)
    return res.json({ whatsappWidget })
  } catch (error) {
    if (error instanceof WhatsAppWidgetError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating WhatsApp widget:', error)
    return res.status(500).json({ error: 'Failed to update WhatsApp widget' })
  }
})

export default router

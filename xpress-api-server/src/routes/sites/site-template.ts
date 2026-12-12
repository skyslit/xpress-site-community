import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { siteIdQuerySchema } from '../../lib/site-id-query'
import { getTemplate, putTemplate } from '../../services/site-template'
import {
  putTemplateBodySchema,
  TemplateError,
} from '../../services/site-template/schemas'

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

router.get('/template', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const template = await getTemplate(siteId)
    return res.json({ template })
  } catch (error) {
    if (error instanceof TemplateError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching site template:', error)
    return res.status(500).json({ error: 'Failed to fetch site template' })
  }
})

router.put('/template', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putTemplateBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const template = await putTemplate(siteId, bodyResult.data.template)
    return res.json({ template })
  } catch (error) {
    if (error instanceof TemplateError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating site template:', error)
    return res.status(500).json({ error: 'Failed to update site template' })
  }
})

export default router

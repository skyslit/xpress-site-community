import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getFaviconSeo, putFaviconSeo } from '../../services/site-favicon-seo'
import {
  FaviconSeoError,
  putFaviconSeoBodySchema,
  siteIdQuerySchema,
} from '../../services/site-favicon-seo/schemas'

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

router.get('/favicon-seo', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const faviconSeo = await getFaviconSeo(siteId)
    return res.json({ faviconSeo })
  } catch (error) {
    if (error instanceof FaviconSeoError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching favicon SEO:', error)
    return res.status(500).json({ error: 'Failed to fetch favicon SEO' })
  }
})

router.put('/favicon-seo', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putFaviconSeoBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const faviconSeo = await putFaviconSeo(siteId, bodyResult.data.faviconSeo)
    return res.json({ faviconSeo })
  } catch (error) {
    if (error instanceof FaviconSeoError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating favicon SEO:', error)
    return res.status(500).json({ error: 'Failed to update favicon SEO' })
  }
})

export default router

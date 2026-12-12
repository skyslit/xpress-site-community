import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getCustomScripts, putCustomScripts } from '../../services/site-custom-scripts'
import {
  customScriptsBodySchema,
  siteIdQuerySchema,
} from '../../services/site-integrations/schemas'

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

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/custom-scripts', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const scripts = await getCustomScripts(siteId)
    return res.json(scripts)
  } catch (error) {
    console.error('Error fetching custom scripts:', error)
    return res.status(500).json({ error: 'Failed to fetch custom scripts' })
  }
})

router.put('/custom-scripts', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const bodyResult = customScriptsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }
    const result = await putCustomScripts(siteId, bodyResult.data)
    return res.json({ success: true, ...result })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error saving custom scripts:', error)
    return res.status(500).json({ error: 'Failed to save custom scripts' })
  }
})

export default router

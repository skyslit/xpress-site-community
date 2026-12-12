import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getTemporarilyClosedStatus,
  putTemporarilyClosedStatus,
  TemporarilyClosedError,
} from '../../services/store-temporarily-closed'
import {
  putTemporarilyClosedBodySchema,
  siteIdQuerySchema,
} from '../../services/store-temporarily-closed/schemas'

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

/** GET /api/sites/v1/store/temporarily-closed?siteId= */
router.get('/temporarily-closed', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const status = await getTemporarilyClosedStatus(siteId)
    return res.json(status)
  } catch (error) {
    if (error instanceof TemporarilyClosedError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching temporarily closed status:', error)
    return res.status(500).json({ error: 'Failed to fetch temporarily closed status' })
  }
})

/** PUT /api/sites/v1/store/temporarily-closed */
router.put('/temporarily-closed', requireSiteAccess, async (req, res) => {
  try {
    const parsed = putTemporarilyClosedBodySchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const status = await putTemporarilyClosedStatus(parsed.data)
    return res.json(status)
  } catch (error) {
    if (error instanceof TemporarilyClosedError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating temporarily closed status:', error)
    return res.status(500).json({ error: 'Failed to update temporarily closed status' })
  }
})

export default router

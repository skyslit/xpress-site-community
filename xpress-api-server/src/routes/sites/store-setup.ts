import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getStoreSetup, patchStoreSetup } from '../../services/store-setup'
import {
  patchStoreSetupBodySchema,
  siteIdQuerySchema,
} from '../../services/store-setup/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['dashboard'] },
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

router.get('/setup', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const storeSetup = await getStoreSetup(siteId)
    return res.json({ storeSetup })
  } catch (error) {
    if (error instanceof Error && error.message === 'SITE_NOT_FOUND') {
      return res.status(404).json({ error: 'Site not found' })
    }
    console.error('Error fetching store setup:', error)
    return res.status(500).json({ error: 'Failed to fetch store setup' })
  }
})

router.patch('/setup', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = patchStoreSetupBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const storeSetup = await patchStoreSetup(siteId, bodyResult.data)
    return res.json({ storeSetup })
  } catch (error) {
    if (error instanceof Error && error.message === 'SITE_NOT_FOUND') {
      return res.status(404).json({ error: 'Site not found' })
    }
    console.error('Error updating store setup:', error)
    return res.status(500).json({ error: 'Failed to update store setup' })
  }
})

export default router

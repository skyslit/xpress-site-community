import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getBasicInfo, putBasicInfo } from '../../services/site-basic-info'
import {
  BasicInfoError,
  putBasicInfoBodySchema,
  siteIdQuerySchema,
} from '../../services/site-basic-info/schemas'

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

router.get('/basic-info', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const basicInfo = await getBasicInfo(siteId)
    return res.json({ basicInfo })
  } catch (error) {
    if (error instanceof BasicInfoError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching basic info:', error)
    return res.status(500).json({ error: 'Failed to fetch basic info' })
  }
})

router.put('/basic-info', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putBasicInfoBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const basicInfo = await putBasicInfo(siteId, bodyResult.data.basicInfo)
    return res.json({ basicInfo })
  } catch (error) {
    if (error instanceof BasicInfoError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating basic info:', error)
    return res.status(500).json({ error: 'Failed to update basic info' })
  }
})

export default router

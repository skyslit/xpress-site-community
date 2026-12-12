import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { listSavedBoxes, saveSavedBox } from '../../services/store-saved-boxes'
import {
  saveSavedBoxBodySchema,
  siteIdQuerySchema,
} from '../../services/store-saved-boxes/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products'] },
])

function validationErrorMessage(error: import('zod').ZodError): string {
  return error.issues[0]?.message ?? 'Invalid request'
}

router.get('/saved-boxes', requireSiteAccess, async (req, res) => {
  try {
    const parsed = siteIdQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
    })
    if (!parsed.success) {
      return res.status(400).json({ error: validationErrorMessage(parsed.error) })
    }

    const result = await listSavedBoxes(parsed.data.siteId)
    return res.json(result)
  } catch (error) {
    console.error('Error listing saved boxes:', error)
    return res.status(500).json({ error: 'Failed to list saved boxes' })
  }
})

router.post('/saved-boxes', requireSiteAccess, async (req, res) => {
  try {
    const siteParsed = siteIdQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
    })
    if (!siteParsed.success) {
      return res.status(400).json({ error: validationErrorMessage(siteParsed.error) })
    }

    const bodyParsed = saveSavedBoxBodySchema.safeParse(req.body)
    if (!bodyParsed.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyParsed.error) })
    }

    const result = await saveSavedBox(siteParsed.data.siteId, bodyParsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error saving box:', error)
    return res.status(500).json({ error: 'Failed to save box' })
  }
})

export default router

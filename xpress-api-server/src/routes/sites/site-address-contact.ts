import express from 'express'
import { z } from 'zod'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { getAddressContact, putAddressContact } from '../../services/site-address-contact'
import {
  AddressContactError,
  putAddressContactBodySchema,
  siteIdQuerySchema,
} from '../../services/site-address-contact/schemas'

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

router.get('/address-contact', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const addressContact = await getAddressContact(siteId)
    return res.json({ addressContact })
  } catch (error) {
    if (error instanceof AddressContactError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error fetching address contact:', error)
    return res.status(500).json({ error: 'Failed to fetch address contact' })
  }
})

router.put('/address-contact', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putAddressContactBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const addressContact = await putAddressContact(siteId, bodyResult.data.addressContact)
    return res.json({ addressContact })
  } catch (error) {
    if (error instanceof AddressContactError) {
      return res.status(error.status).json({ error: error.message })
    }
    console.error('Error updating address contact:', error)
    return res.status(500).json({ error: 'Failed to update address contact' })
  }
})

export default router

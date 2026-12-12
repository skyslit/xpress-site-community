import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  getDeliverySettings,
  putDeliveryOptions,
  putInternationalOption,
  putStoreAddress,
} from '../../services/store-delivery-settings'
import {
  putDeliveryOptionsBodySchema,
  putInternationalOptionBodySchema,
  siteIdQuerySchema,
  storeAddressInputSchema,
} from '../../services/store-delivery-settings/schemas'
const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['settings'] },
])

function validationErrorMessage(error: { issues: Array<{ message?: string }> }): string {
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

router.get('/delivery-settings', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const settings = await getDeliverySettings(siteId)
    return res.json(settings)
  } catch (error) {
    console.error('Error fetching delivery settings:', error)
    return res.status(500).json({ error: 'Failed to fetch delivery settings' })
  }
})

router.put('/delivery-options', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putDeliveryOptionsBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putDeliveryOptions(siteId, bodyResult.data.deliveryOptions)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error updating delivery options:', error)
    return res.status(500).json({ error: 'Failed to update delivery options' })
  }
})

router.put('/store-address', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = storeAddressInputSchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putStoreAddress(siteId, bodyResult.data)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error saving store address:', error)
    return res.status(500).json({ error: 'Failed to save store address' })
  }
})

router.put('/international-option', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const bodyResult = putInternationalOptionBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      return res.status(400).json({ error: validationErrorMessage(bodyResult.error) })
    }

    const result = await putInternationalOption(siteId, bodyResult.data.internationalOption)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(400).json({ error: (error as Error).message })
    }
    console.error('Error saving international option:', error)
    return res.status(500).json({ error: 'Failed to save international option' })
  }
})

export default router

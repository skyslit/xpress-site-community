import express from 'express'
import { xpressSecurity, xpressOffers } from '@skyslit/xpress-defense'
import {
  createOffer,
  deleteOffer,
  getOffer,
  listOffers,
  setOfferStatus,
  updateOffer,
} from '../../services/store-offers'
import {
  listOffersQuerySchema,
  offerIdParamSchema,
  siteIdQuerySchema,
} from '../../services/store-offers/schemas'

const router = express.Router()

function parseBooleanFlag(value: unknown): boolean {
  return value === '1' || value === 'true'
}

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['offers'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseOfferIdParam(req: express.Request): string | null {
  const parsed = offerIdParamSchema.safeParse({
    offerId: typeof req.params.offerId === 'string' ? req.params.offerId : '',
  })
  return parsed.success ? parsed.data.offerId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/offers', requireSiteAccess, async (req, res) => {
  try {
    const parsed = listOffersQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      page: req.query.page,
      limit: req.query.limit,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    })
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid query' })
    }

    const result = await listOffers(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error listing offers:', error)
    return res.status(500).json({ error: 'Failed to list offers' })
  }
})

router.get('/offers/for-product', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const productId = typeof req.query.productId === 'string' ? req.query.productId : ''
    if (!/^[a-fA-F0-9]{24}$/.test(productId)) {
      return res.status(400).json({ error: 'Invalid product id' })
    }

    const includeUpcoming = parseBooleanFlag(req.query.includeUpcoming)
    const offers = await xpressOffers.listActiveComboOffersForProduct(siteId, productId, { includeUpcoming })
    return res.json({ offers })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error listing product offers:', error)
    return res.status(500).json({ error: 'Failed to list offers' })
  }
})

router.post('/offers', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const offer = await createOffer(siteId, req.body)
    return res.json({ success: true, offer })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error creating offer:', error)
    return res.status(500).json({ error: 'Failed to create offer' })
  }
})

router.get('/offers/:offerId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const offerId = parseOfferIdParam(req)
    if (!offerId) {
      return res.status(400).json({ error: 'Invalid offer id' })
    }

    const offer = await getOffer(siteId, offerId)
    return res.json({ offer })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching offer:', error)
    return res.status(500).json({ error: 'Failed to load offer' })
  }
})

router.patch('/offers/:offerId/status', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const offerId = parseOfferIdParam(req)
    if (!offerId) {
      return res.status(400).json({ error: 'Invalid offer id' })
    }

    const offer = await setOfferStatus(siteId, offerId, req.body)
    return res.json({ success: true, offer })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating offer status:', error)
    return res.status(500).json({ error: 'Failed to update offer' })
  }
})

router.patch('/offers/:offerId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const offerId = parseOfferIdParam(req)
    if (!offerId) {
      return res.status(400).json({ error: 'Invalid offer id' })
    }

    const offer = await updateOffer(siteId, offerId, req.body)
    return res.json({ success: true, offer })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating offer:', error)
    return res.status(500).json({ error: 'Failed to update offer' })
  }
})

router.delete('/offers/:offerId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const offerId = parseOfferIdParam(req)
    if (!offerId) {
      return res.status(400).json({ error: 'Invalid offer id' })
    }

    await deleteOffer(siteId, offerId)
    return res.json({ success: true })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error deleting offer:', error)
    return res.status(500).json({ error: 'Failed to delete offer' })
  }
})

export default router

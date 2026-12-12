import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  addProductToCollection,
  createCollection,
  deleteCollection,
  getCollection,
  listCollectionProducts,
  listCollections,
  removeProductFromCollection,
  updateCollection,
} from '../../services/store-collections'
import {
  addCollectionProductBodySchema,
  collectionIdParamSchema,
  collectionProductsListQuerySchema,
  collectionsListQuerySchema,
  productIdParamSchema,
  siteIdQuerySchema,
} from '../../services/store-collections/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseCollectionIdParam(req: express.Request): string | null {
  const parsed = collectionIdParamSchema.safeParse({
    collectionId: typeof req.params.collectionId === 'string' ? req.params.collectionId : '',
  })
  return parsed.success ? parsed.data.collectionId : null
}

function parseProductIdParam(req: express.Request): string | null {
  const parsed = productIdParamSchema.safeParse({
    productId: typeof req.params.productId === 'string' ? req.params.productId : '',
  })
  return parsed.success ? parsed.data.productId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/collections', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const query = collectionsListQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    })
    const page = query.success ? query.data.page : 1
    const limit = query.success ? query.data.limit : 20
    const search = query.success ? query.data.search : undefined

    const result = await listCollections(siteId, page, limit, search)
    return res.json(result)
  } catch (error) {
    console.error('Error listing collections:', error)
    return res.status(500).json({ error: 'Failed to list collections' })
  }
})

router.post('/collections', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const collection = await createCollection(siteId, req.body)
    return res.status(201).json({ success: true, collection })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error creating collection:', error)
    return res.status(500).json({ error: 'Failed to create collection' })
  }
})

router.get('/collections/:collectionId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const collectionId = parseCollectionIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!collectionId) {
      return res.status(400).json({ error: 'Invalid collection id' })
    }

    const collection = await getCollection(siteId, collectionId)
    return res.json({ collection })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error getting collection:', error)
    return res.status(500).json({ error: 'Failed to get collection' })
  }
})

router.patch('/collections/:collectionId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const collectionId = parseCollectionIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!collectionId) {
      return res.status(400).json({ error: 'Invalid collection id' })
    }

    const collection = await updateCollection(siteId, collectionId, req.body)
    return res.json({ success: true, collection })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating collection:', error)
    return res.status(500).json({ error: 'Failed to update collection' })
  }
})

router.delete('/collections/:collectionId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const collectionId = parseCollectionIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!collectionId) {
      return res.status(400).json({ error: 'Invalid collection id' })
    }

    await deleteCollection(siteId, collectionId)
    return res.json({ success: true })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error deleting collection:', error)
    return res.status(500).json({ error: 'Failed to delete collection' })
  }
})

router.get('/collections/:collectionId/products', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const collectionId = parseCollectionIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!collectionId) {
      return res.status(400).json({ error: 'Invalid collection id' })
    }

    const query = collectionProductsListQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    })
    const page = query.success ? query.data.page : 1
    const limit = query.success ? query.data.limit : 50
    const search = query.success ? query.data.search : undefined

    const result = await listCollectionProducts(siteId, collectionId, page, limit, search)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error listing collection products:', error)
    return res.status(500).json({ error: 'Failed to list collection products' })
  }
})

router.post('/collections/:collectionId/products', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const collectionId = parseCollectionIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!collectionId) {
      return res.status(400).json({ error: 'Invalid collection id' })
    }

    const body = addCollectionProductBodySchema.safeParse(req.body)
    if (!body.success) {
      return res.status(400).json({
        error: body.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const result = await addProductToCollection(siteId, collectionId, body.data.productId)
    return res.status(201).json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error adding product to collection:', error)
    return res.status(500).json({ error: 'Failed to add product to collection' })
  }
})

router.delete(
  '/collections/:collectionId/products/:productId',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      const collectionId = parseCollectionIdParam(req)
      const productId = parseProductIdParam(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      if (!collectionId) {
        return res.status(400).json({ error: 'Invalid collection id' })
      }
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      await removeProductFromCollection(siteId, collectionId, productId)
      return res.json({ success: true })
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 404) {
        return res.status(404).json({ error: (error as Error).message })
      }
      console.error('Error removing product from collection:', error)
      return res.status(500).json({ error: 'Failed to remove product from collection' })
    }
  },
)

export default router

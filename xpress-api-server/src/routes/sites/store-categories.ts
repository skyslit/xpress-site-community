import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  addProductToCategory,
  createCategory,
  deleteCategory,
  getCategory,
  listCategories,
  listCategoryProducts,
  removeProductFromCategory,
  syncCategoryProducts,
  updateCategory,
} from '../../services/store-categories'
import {
  addCategoryProductBodySchema,
  categoriesListQuerySchema,
  categoryIdParamSchema,
  categoryProductsListQuerySchema,
  productIdParamSchema,
  siteIdQuerySchema,
} from '../../services/store-categories/schemas'

const router = express.Router()

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products'] },
])

/** Category/catalog reads for product manage UI and in-app/offline order picker. */
const requireProductsOrOrdersAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products', 'orders'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseCategoryIdParam(req: express.Request): string | null {
  const parsed = categoryIdParamSchema.safeParse({
    categoryId: typeof req.params.categoryId === 'string' ? req.params.categoryId : '',
  })
  return parsed.success ? parsed.data.categoryId : null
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

router.get('/categories', requireProductsOrOrdersAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const query = categoriesListQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    })
    const page = query.success ? query.data.page : 1
    const limit = query.success ? query.data.limit : 20
    const search = query.success ? query.data.search : undefined

    const result = await listCategories(siteId, page, limit, search)
    return res.json(result)
  } catch (error) {
    console.error('Error listing categories:', error)
    return res.status(500).json({ error: 'Failed to list categories' })
  }
})

router.post('/categories', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const category = await createCategory(siteId, req.body)
    return res.status(201).json({ success: true, category })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error creating category:', error)
    return res.status(500).json({ error: 'Failed to create category' })
  }
})

router.get('/categories/:categoryId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const categoryId = parseCategoryIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!categoryId) {
      return res.status(400).json({ error: 'Invalid category id' })
    }

    const category = await getCategory(siteId, categoryId)
    return res.json({ category })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error getting category:', error)
    return res.status(500).json({ error: 'Failed to get category' })
  }
})

router.patch('/categories/:categoryId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const categoryId = parseCategoryIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!categoryId) {
      return res.status(400).json({ error: 'Invalid category id' })
    }

    const category = await updateCategory(siteId, categoryId, req.body)
    return res.json({ success: true, category })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating category:', error)
    return res.status(500).json({ error: 'Failed to update category' })
  }
})

router.delete('/categories/:categoryId', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const categoryId = parseCategoryIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!categoryId) {
      return res.status(400).json({ error: 'Invalid category id' })
    }

    await deleteCategory(siteId, categoryId)
    return res.json({ success: true })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error deleting category:', error)
    return res.status(500).json({ error: 'Failed to delete category' })
  }
})

router.get('/categories/:categoryId/products', requireProductsOrOrdersAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const categoryId = parseCategoryIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!categoryId) {
      return res.status(400).json({ error: 'Invalid category id' })
    }

    const query = categoryProductsListQuerySchema.safeParse({
      page: req.query.page,
      limit: req.query.limit,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    })
    const page = query.success ? query.data.page : 1
    const limit = query.success ? query.data.limit : 50
    const search = query.success ? query.data.search : undefined

    const result = await listCategoryProducts(siteId, categoryId, page, limit, search)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 404) {
      return res.status(404).json({ error: (error as Error).message })
    }
    console.error('Error listing category products:', error)
    return res.status(500).json({ error: 'Failed to list category products' })
  }
})

router.post('/categories/:categoryId/products', requireSiteAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const categoryId = parseCategoryIdParam(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    if (!categoryId) {
      return res.status(400).json({ error: 'Invalid category id' })
    }

    const body = addCategoryProductBodySchema.safeParse(req.body)
    if (!body.success) {
      return res.status(400).json({
        error: body.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const result = await addProductToCategory(siteId, categoryId, body.data.productId)
    return res.status(201).json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error adding product to category:', error)
    return res.status(500).json({ error: 'Failed to add product to category' })
  }
})

/** Same contract as Expo/web-app: PUT { siteId, categoryId, productIdsToAdd?, productIdsToRemove? } */
router.put('/category-products/sync', requireSiteAccess, async (req, res) => {
  try {
    const { siteId, categoryId, productIdsToAdd, productIdsToRemove } = req.body ?? {}
    const result = await syncCategoryProducts({
      siteId,
      categoryId,
      productIdsToAdd,
      productIdsToRemove,
    })
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('category-products/sync:', error)
    return res.status(500).json({ error: 'Failed to sync category products' })
  }
})

router.delete(
  '/categories/:categoryId/products/:productId',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      const categoryId = parseCategoryIdParam(req)
      const productId = parseProductIdParam(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      if (!categoryId) {
        return res.status(400).json({ error: 'Invalid category id' })
      }
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      await removeProductFromCategory(siteId, categoryId, productId)
      return res.json({ success: true })
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 404) {
        return res.status(404).json({ error: (error as Error).message })
      }
      console.error('Error removing product from category:', error)
      return res.status(500).json({ error: 'Failed to remove product from category' })
    }
  },
)

export default router

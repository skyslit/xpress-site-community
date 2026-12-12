import express from 'express'
import multer from 'multer'
import { xpressSecurity } from '@skyslit/xpress-defense'
import {
  buildImportTemplateCsv,
  createProduct,
  deleteProduct,
  duplicateProduct,
  getDigitalAssets,
  getLinkedOptions,
  createLinkedVariant,
  deleteLinkedOptionsDocument,
  deleteLinkedVariant,
  getProduct,
  getActiveProductExportJob,
  getActiveProductImportJob,
  getProductExportDownload,
  getProductExportJob,
  getProductImportJob,
  getUsedOptionTitles,
  getProductWhoViewed,
  listProducts,
  listUnpublishedProducts,
  MAX_IMPORT_FILE_BYTES,
  publishUnpublishedProduct,
  saveDigitalAssets,
  startProductExport,
  startProductImport,
  unpublishProduct,
  updateLinkedMapping,
  updateLinkedOption,
  upsertLinkedOptions,
  updateProduct,
  updateProductSlug,
  validateProductImport,
  validateProductImportRows,
} from '../../services/store-products'
import {
  addProductReviewPhoto,
  createProductReview,
  deleteProductReview,
  listProductReviews,
  removeProductReviewPhoto,
  updateProductReview,
  updateProductReviewStatus,
} from '../../services/store-product-reviews'
import {
  deleteProductQuerySchema,
  getProductQuerySchema,
  listProductsQuerySchema,
  listUnpublishedProductsQuerySchema,
  parsePublishUnpublishedProductBody,
  parseStartProductExportBody,
  productIdParamSchema,
  siteIdQuerySchema,
} from '../../services/store-products/schemas'
const router = express.Router()

const reviewUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true)
      return
    }
    cb(new Error('Only image uploads are allowed'))
  },
})

const csvImportUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_FILE_BYTES },
  fileFilter: (_req, file, cb) => {
    const name = (file.originalname || '').toLowerCase()
    const okType =
      file.mimetype === 'text/csv' ||
      file.mimetype === 'application/vnd.ms-excel' ||
      file.mimetype ===
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      file.mimetype === 'text/plain' ||
      file.mimetype === 'application/csv' ||
      file.mimetype === 'application/octet-stream' ||
      name.endsWith('.csv') ||
      name.endsWith('.txt') ||
      name.endsWith('.xls') ||
      name.endsWith('.xlsx')
    if (okType) {
      cb(null, true)
      return
    }
    cb(new Error('Only .csv, .txt, .xls, and .xlsx files are allowed'))
  },
})

function handleImportFileUpload(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction,
) {
  csvImportUpload.single('file')(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid CSV upload',
      })
    }
    return next()
  })
}

const requireSiteAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products'] },
])

/** Product list for manage UI and in-app/offline order picker. */
const requireProductsOrOrdersAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['products', 'orders'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseProductIdParam(req: express.Request): string | null {
  const parsed = productIdParamSchema.safeParse({
    productId: typeof req.params.productId === 'string' ? req.params.productId : '',
  })
  return parsed.success ? parsed.data.productId : null
}

function parseReviewIdParam(req: express.Request): string | null {
  const reviewId = typeof req.params.reviewId === 'string' ? req.params.reviewId : ''
  return /^[a-fA-F0-9]{24}$/.test(reviewId) ? reviewId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/manage/products', requireProductsOrOrdersAccess, async (req, res) => {
  try {
    const parsed = listProductsQuerySchema.safeParse(req.query)

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const result = await listProducts(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error listing manage products:', error)
    return res.status(500).json({ error: 'Failed to fetch products' })
  }
})

router.post('/manage/products', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const product = await createProduct(siteId, req.body)
    return res.status(201).json({ success: true, product })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error creating product:', error)
    return res.status(500).json({ error: 'Failed to create product' })
  }
})

router.get('/manage/products/import/template', requireSiteAccess, async (_req, res) => {
  try {
    const csv = buildImportTemplateCsv()
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="xpress-product-import-template.csv"',
    )
    return res.status(200).send(csv)
  } catch (error) {
    console.error('Error building product import template:', error)
    return res.status(500).json({ error: 'Failed to download import template' })
  }
})

router.post(
  '/manage/products/import/validate',
  requireSiteAccess,
  handleImportFileUpload,
  async (req, res) => {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }
    const file = req.file
    if (!file?.buffer) {
      return res.status(400).json({ error: 'CSV file is required (field name: file)' })
    }

    try {
      const preview = await validateProductImport(siteId, {
        buffer: file.buffer,
        originalname: file.originalname,
      })
      return res.json({ success: true, preview })
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error validating product import:', error)
      return res.status(500).json({ error: 'Failed to validate product import' })
    }
  },
)

router.post('/manage/products/import/validate-rows', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null
  if (!rows) {
    return res.status(400).json({ error: 'rows is required' })
  }

  try {
    const preview = await validateProductImportRows(siteId, rows)
    return res.json({ success: true, preview })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error validating product import rows:', error)
    return res.status(500).json({ error: 'Failed to validate product import' })
  }
})

router.post('/manage/products/import', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null
  if (!rows) {
    return res.status(400).json({ error: 'rows is required' })
  }

  try {
    const result = await startProductImport(siteId, rows)
    return res.status(202).json({ success: true, ...result })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error starting product import:', error)
    return res.status(500).json({ error: 'Failed to start product import' })
  }
})

// Must be registered before /import/:jobId so "active" is not treated as an id
router.get('/manage/products/import/active', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const job = await getActiveProductImportJob(siteId)
    return res.json({ success: true, job })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching active product import job:', error)
    return res.status(500).json({ error: 'Failed to fetch active import job' })
  }
})

router.get('/manage/products/import/:jobId', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }
  const jobId = typeof req.params.jobId === 'string' ? req.params.jobId : ''
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    return res.status(400).json({ error: 'Invalid job id' })
  }

  try {
    const job = await getProductImportJob(siteId, jobId)
    return res.json({ success: true, job })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching product import job:', error)
    return res.status(500).json({ error: 'Failed to fetch import job' })
  }
})

router.post('/manage/products/export', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const body = parseStartProductExportBody(req.body)
    const result = await startProductExport(siteId, body)
    return res.status(202).json({ success: true, ...result })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error starting product export:', error)
    return res.status(500).json({ error: 'Failed to start product export' })
  }
})

// Must be registered before /export/:jobId so "active" is not treated as an id
router.get('/manage/products/export/active', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const job = await getActiveProductExportJob(siteId)
    return res.json({ success: true, job })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching active product export job:', error)
    return res.status(500).json({ error: 'Failed to fetch active export job' })
  }
})

router.get('/manage/products/export/:jobId/download', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }
  const jobId = typeof req.params.jobId === 'string' ? req.params.jobId : ''
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    return res.status(400).json({ error: 'Invalid job id' })
  }

  try {
    const { buffer, fileName } = await getProductExportDownload(siteId, jobId)
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`)
    return res.status(200).send(buffer)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error downloading product export:', error)
    return res.status(500).json({ error: 'Failed to download export' })
  }
})

router.get('/manage/products/export/:jobId', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }
  const jobId = typeof req.params.jobId === 'string' ? req.params.jobId : ''
  if (!/^[a-fA-F0-9]{24}$/.test(jobId)) {
    return res.status(400).json({ error: 'Invalid job id' })
  }

  try {
    const job = await getProductExportJob(siteId, jobId)
    return res.json({ success: true, job })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching product export job:', error)
    return res.status(500).json({ error: 'Failed to fetch export job' })
  }
})

router.get('/manage/products/unpublished', requireSiteAccess, async (req, res) => {
  try {
    const parsed = listUnpublishedProductsQuerySchema.safeParse(req.query)

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const result = await listUnpublishedProducts(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error listing unpublished products:', error)
    return res.status(500).json({ error: 'Failed to fetch unpublished products' })
  }
})

router.post('/manage/products/unpublished/publish', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const { productId } = parsePublishUnpublishedProductBody(req.body)
    const result = await publishUnpublishedProduct(siteId, productId)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 403 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error publishing unpublished product:', error)
    return res.status(500).json({ error: 'Failed to publish product' })
  }
})

router.get('/manage/products/used-option-titles', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const result = await getUsedOptionTitles(siteId)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching used option titles:', error)
    return res.status(500).json({ error: 'Failed to fetch used option titles' })
  }
})

router.get('/manage/products/:productId', requireSiteAccess, async (req, res) => {
  try {
    const parsed = getProductQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      unpublished: typeof req.query.unpublished === 'string' ? req.query.unpublished : undefined,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request',
      })
    }

    const productId = parseProductIdParam(req)
    if (!productId) {
      return res.status(400).json({ error: 'Invalid product id' })
    }

    const product = await getProduct(parsed.data.siteId, productId, {
      unpublished: parsed.data.unpublished,
    })
    return res.json({ product })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching product:', error)
    return res.status(500).json({ error: 'Failed to fetch product' })
  }
})

router.put('/manage/products', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const product = await updateProduct(siteId, req.body)
    return res.json({ success: true, product })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating product:', error)
    return res.status(500).json({ error: 'Failed to update product' })
  }
})

router.post('/manage/products/duplicate', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const product = await duplicateProduct(siteId, req.body)
    return res.status(201).json({ success: true, product })
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error duplicating product:', error)
    return res.status(500).json({ error: 'Failed to duplicate product' })
  }
})

router.put('/manage/products/update-slug', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  try {
    const result = await updateProductSlug(siteId, req.body)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404 || status === 409) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating product slug:', error)
    return res.status(500).json({ error: 'Failed to update product slug' })
  }
})

router.delete('/manage/products', requireSiteAccess, async (req, res) => {
  const siteId = parseSiteIdQuery(req)
  if (!siteId) {
    return res.status(400).json({ error: 'A valid siteId query parameter is required' })
  }

  const parsed = deleteProductQuerySchema.safeParse({
    productId: typeof req.query.productId === 'string' ? req.query.productId : '',
    softDelete:
      typeof req.query.softDelete === 'string' ? req.query.softDelete : undefined,
  })

  if (!parsed.success) {
    return res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Invalid request',
    })
  }

  try {
    const result = parsed.data.softDelete
      ? await unpublishProduct(siteId, parsed.data.productId)
      : await deleteProduct(siteId, parsed.data.productId)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error deleting product:', error)
    return res.status(500).json({ error: 'Failed to delete product' })
  }
})

router.get(
  '/manage/products/:productId/linked-options',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      const linkedOptionsCollectionId =
        typeof req.query.linkedOptionsCollectionId === 'string'
          ? req.query.linkedOptionsCollectionId
          : undefined

      const result = await getLinkedOptions(siteId, productId, linkedOptionsCollectionId)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error fetching linked options:', error)
      return res.status(500).json({ error: 'Failed to fetch linked options' })
    }
  },
)

router.put(
  '/manage/products/:productId/linked-options',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      const result = await upsertLinkedOptions(siteId, productId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error updating linked options:', error)
      return res.status(500).json({ error: 'Failed to update linked options' })
    }
  },
)

router.delete(
  '/manage/products/:productId/linked-options',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const result = await deleteLinkedOptionsDocument(siteId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error deleting linked options document:', error)
      return res.status(500).json({ error: 'Failed to delete linked options document' })
    }
  },
)

router.post(
  '/manage/products/:productId/linked-options/create-variant',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const result = await createLinkedVariant(siteId, req.params.productId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error adding variant to linked options:', error)
      return res.status(500).json({ error: 'Failed to add variant' })
    }
  },
)

router.patch(
  '/manage/products/:productId/linked-options/update-mapping',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const result = await updateLinkedMapping(siteId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error updating mapping in linked options:', error)
      return res.status(500).json({ error: 'Failed to update mapping' })
    }
  },
)

router.put(
  '/manage/products/:productId/linked-options/update-option',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const result = await updateLinkedOption(siteId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error updating option in linked options:', error)
      return res.status(500).json({ error: 'Failed to update option' })
    }
  },
)

router.delete(
  '/manage/products/:productId/linked-options/delete-variant',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const result = await deleteLinkedVariant(siteId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error deleting variant from linked options:', error)
      return res.status(500).json({ error: 'Failed to delete variant' })
    }
  },
)

router.get(
  '/manage/products/:productId/digital-asset',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      const result = await getDigitalAssets(siteId, productId)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error fetching digital assets:', error)
      return res.status(500).json({ error: 'Failed to fetch digital assets' })
    }
  },
)

router.put(
  '/manage/products/:productId/digital-asset',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      const result = await saveDigitalAssets(siteId, productId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error saving digital assets:', error)
      return res.status(500).json({ error: 'Failed to save digital assets' })
    }
  },
)

router.get(
  '/manage/products/:productId/reviews',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }
      const result = await listProductReviews(siteId, productId, req.query)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error fetching product reviews:', error)
      return res.status(500).json({ error: 'Failed to fetch product reviews' })
    }
  },
)

router.post(
  '/manage/products/:productId/reviews',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }
      const result = await createProductReview(siteId, productId, req.body)
      return res.status(201).json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error creating product review:', error)
      return res.status(500).json({ error: 'Failed to create product review' })
    }
  },
)

router.patch(
  '/manage/products/:productId/reviews/:reviewId',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      const reviewId = parseReviewIdParam(req)
      if (!productId || !reviewId) {
        return res.status(400).json({ error: 'Invalid product or review id' })
      }
      const result = await updateProductReview(siteId, productId, reviewId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 403 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error updating product review:', error)
      return res.status(500).json({ error: 'Failed to update product review' })
    }
  },
)

router.delete(
  '/manage/products/:productId/reviews/:reviewId',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      const reviewId = parseReviewIdParam(req)
      if (!productId || !reviewId) {
        return res.status(400).json({ error: 'Invalid product or review id' })
      }
      const result = await deleteProductReview(siteId, productId, reviewId)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error deleting product review:', error)
      return res.status(500).json({ error: 'Failed to delete product review' })
    }
  },
)

router.patch(
  '/manage/products/:productId/reviews/:reviewId/status',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      const reviewId = parseReviewIdParam(req)
      if (!productId || !reviewId) {
        return res.status(400).json({ error: 'Invalid product or review id' })
      }
      const result = await updateProductReviewStatus(siteId, productId, reviewId, req.body)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error updating product review status:', error)
      return res.status(500).json({ error: 'Failed to update product review status' })
    }
  },
)

router.put(
  '/manage/products/:productId/reviews/:reviewId/photos',
  requireSiteAccess,
  (req, res, next) => {
    reviewUpload.single('image')(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          error: err instanceof Error ? err.message : 'Invalid file upload',
        })
      }
      next()
    })
  },
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      const reviewId = parseReviewIdParam(req)
      if (!productId || !reviewId) {
        return res.status(400).json({ error: 'Invalid product or review id' })
      }
      const file = req.file
      if (!file) {
        return res.status(400).json({ error: 'Image file is required' })
      }
      const result = await addProductReviewPhoto(siteId, productId, reviewId, file.buffer)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 403 || status === 404 || status === 413) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error adding review photo:', error)
      return res.status(500).json({ error: 'Failed to add review photo' })
    }
  },
)

router.delete(
  '/manage/products/:productId/reviews/:reviewId/photos',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }
      const productId = parseProductIdParam(req)
      const reviewId = parseReviewIdParam(req)
      if (!productId || !reviewId) {
        return res.status(400).json({ error: 'Invalid product or review id' })
      }
      const photoPath =
        typeof req.body?.photoPath === 'string' ? req.body.photoPath : ''
      const result = await removeProductReviewPhoto(siteId, productId, reviewId, photoPath)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 403 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error removing review photo:', error)
      return res.status(500).json({ error: 'Failed to remove review photo' })
    }
  },
)

router.get(
  '/manage/products/:productId/who-viewed',
  requireSiteAccess,
  async (req, res) => {
    try {
      const siteId = parseSiteIdQuery(req)
      if (!siteId) {
        return res.status(400).json({ error: 'A valid siteId query parameter is required' })
      }

      const productId = parseProductIdParam(req)
      if (!productId) {
        return res.status(400).json({ error: 'Invalid product id' })
      }

      const metric = typeof req.query.metric === 'string' ? req.query.metric : ''
      if (
        metric !== 'product-views' &&
        metric !== 'product-add-to-cart' &&
        metric !== 'product-purchase'
      ) {
        return res.status(400).json({ error: 'Invalid metric' })
      }

      const result = await getProductWhoViewed(siteId, productId, metric)
      return res.json(result)
    } catch (error) {
      const status = serviceErrorStatus(error)
      if (status === 400 || status === 404) {
        return res.status(status).json({ error: (error as Error).message })
      }
      console.error('Error fetching product who-viewed:', error)
      return res.status(500).json({ error: 'Failed to fetch product analytics' })
    }
  },
)

export default router

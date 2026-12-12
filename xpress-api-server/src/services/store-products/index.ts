import { getDb } from '../../db'
import { findProductMetricsMap, overlayProductMetrics } from './product-metrics'
import type { ListProductsQuery } from './schemas'

export { createProduct } from './create-product'
export { getProduct } from './get-product'
export { getUsedOptionTitles } from './get-used-option-titles'
export { getProductWhoViewed } from './product-who-viewed'
export { updateProduct } from './update-product'
export { getLinkedOptions } from './get-linked-options'
export { upsertLinkedOptions } from './linked-options/upsert-linked-options'
export { deleteLinkedOptionsDocument } from './linked-options/delete-linked-options-document'
export { createLinkedVariant } from './linked-options/create-linked-variant'
export { updateLinkedMapping } from './linked-options/update-linked-mapping'
export { updateLinkedOption } from './linked-options/update-linked-option'
export { deleteLinkedVariant } from './linked-options/delete-linked-variant'
export { getDigitalAssets } from './get-digital-assets'
export { saveDigitalAssets } from './save-digital-assets'
export { duplicateProduct } from './duplicate-product'
export { updateProductSlug } from './update-product-slug'
export { unpublishProduct } from './unpublish-product'
export { publishUnpublishedProduct } from './publish-unpublished-product'
export { listUnpublishedProducts } from './list-unpublished-products'
export { deleteProduct } from './delete-product'
export { buildImportTemplateCsv } from './import/template'
export {
  validateProductImport,
  validateProductImportRows,
  startProductImport,
  getProductImportJob,
  getActiveProductImportJob,
} from './import/run-import'
export { MAX_IMPORT_FILE_BYTES } from './import/constants'
export {
  startProductExport,
  getProductExportJob,
  getActiveProductExportJob,
  getProductExportDownload,
} from './export/run-export'

/** Fields needed for merchant product cards and in-app-sale catalog. */
const LIST_PRODUCT_PROJECTION = {
  _id: 1,
  name: 1,
  price: 1,
  images: 1,
  inStock: 1,
  isDigital: 1,
  rating: 1,
  reviews: 1,
  totalPurchases: 1,
  productCode: 1,
  stockCount: 1,
  hasProductOptions: 1,
  productOptions: 1,
  productOptionTitle: 1,
  isCustomisable: 1,
  customisationRequired: 1,
  customisationLabel: 1,
} as const

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function listProducts(query: ListProductsQuery) {
  const { siteId, page, limit, search, stockFilter } = query
  const db = getDb()
  const collection = db.collection('products')

  const filter: Record<string, unknown> = { siteId }

  const q = search?.trim()
  if (q) {
    const regex = { $regex: escapeRegex(q), $options: 'i' }
    filter.$or = [
      { name: regex },
      { description: regex },
      { brand: regex },
      { productCode: regex },
    ]
  }

  if (stockFilter === 'inStock') {
    filter.inStock = true
  } else if (stockFilter === 'outOfStock') {
    filter.inStock = false
    filter.isDigital = { $ne: true }
  } else if (stockFilter === 'unavailable') {
    filter.isDigital = true
    filter.inStock = false
  }

  const skip = (page - 1) * limit

  const [totalCount, products, unpublishedCount] = await Promise.all([
    collection.countDocuments(filter),
    collection
      .find(filter, { projection: LIST_PRODUCT_PROJECTION })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    db.collection('unpublishedProducts').countDocuments({ siteId }),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit))

  const metricsMap = await findProductMetricsMap(
    db,
    siteId,
    products.map((p) => p._id.toString()),
  )

  const productsWithMetrics = products.map((product) =>
    overlayProductMetrics(product, metricsMap.get(product._id.toString())),
  )

  return {
    products: productsWithMetrics,
    unpublishedCount,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

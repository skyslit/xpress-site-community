import { getDb } from '../../db'
import { findProductMetricsMap, overlayProductMetrics } from './product-metrics'
import type { ListUnpublishedProductsQuery } from './schemas'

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
} as const

function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function listUnpublishedProducts(query: ListUnpublishedProductsQuery) {
  const { siteId, page, limit, search } = query
  const db = getDb()
  const collection = db.collection('unpublishedProducts')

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

  const skip = (page - 1) * limit

  const [totalCount, products] = await Promise.all([
    collection.countDocuments(filter),
    collection
      .find(filter, { projection: LIST_PRODUCT_PROJECTION })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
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
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

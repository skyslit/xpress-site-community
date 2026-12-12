import { getDb } from '../../db'
import { serviceError } from '../store-coupons/schemas'
import {
  buildProductReviewListFilter,
  listProductReviewsQuerySchema,
  serializeReview,
} from './review-utils'

function buildStatusFilter(statusTab?: 'public' | 'private' | 'pending') {
  if (statusTab === 'public') return { status: 'public' }
  if (statusTab === 'private') return { status: 'private' }
  if (statusTab === 'pending') return { status: 'pending' }
  return {}
}

export async function listProductReviews(
  siteId: string,
  productId: string,
  query: unknown,
) {
  const parsed = listProductReviewsQuerySchema.parse({ siteId, ...(query as object) })
  const { page, limit, statusTab, rating, withImages, includeCounts } = parsed

  const db = getDb()
  const collection = db.collection('product_reviews')
  const baseFilter: Record<string, unknown> = buildProductReviewListFilter(
    siteId,
    productId,
    buildStatusFilter(statusTab),
  )

  if (rating) baseFilter.rating = rating
  if (withImages) baseFilter['media.0'] = { $exists: true }

  const skip = (page - 1) * limit
  const totalCount = await collection.countDocuments(baseFilter)
  const totalPages = Math.max(1, Math.ceil(totalCount / limit))

  const reviews = await collection
    .find(baseFilter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray()

  const response: Record<string, unknown> = {
    reviews: reviews.map((review) => serializeReview(review as Record<string, unknown>)),
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }

  if (includeCounts) {
    const [publicCount, privateCount, pendingCount] = await Promise.all([
      collection.countDocuments(buildProductReviewListFilter(siteId, productId, { status: 'public' })),
      collection.countDocuments(buildProductReviewListFilter(siteId, productId, { status: 'private' })),
      collection.countDocuments(buildProductReviewListFilter(siteId, productId, { status: 'pending' })),
    ])
    response.counts = { public: publicCount, private: privateCount, pending: pendingCount }
  }

  return response
}

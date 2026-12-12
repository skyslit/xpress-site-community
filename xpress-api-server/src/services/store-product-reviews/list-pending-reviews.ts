import { z } from 'zod'
import { getDb } from '../../db'
import { serializeReview } from './review-utils'

export const listPendingReviewsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  countOnly: z
    .union([z.literal('true'), z.literal('false')])
    .optional()
    .transform((v) => v === 'true'),
})

export type ListPendingReviewsQuery = z.infer<typeof listPendingReviewsQuerySchema>

export async function listPendingProductReviews(query: ListPendingReviewsQuery) {
  const { siteId, page, limit, countOnly } = query
  const db = getDb()
  const collection = db.collection('product_reviews')
  const baseFilter = { siteId, status: 'pending' }

  const totalCount = await collection.countDocuments(baseFilter)

  if (countOnly) {
    return { pendingCount: totalCount }
  }

  const skip = (page - 1) * limit
  const totalPages = Math.ceil(totalCount / limit)

  const reviews = await collection
    .find(baseFilter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray()

  return {
    reviews: reviews.map((review) => serializeReview(review as Record<string, unknown>)),
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasMore: page < totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

import { z } from 'zod'

export const pendingProductReviewSchema = z.object({
  _id: z.string(),
  productId: z.string(),
  rating: z.number(),
  title: z.string(),
  review: z.string(),
  fullName: z.string(),
  status: z.literal('pending'),
  productName: z.string().optional(),
  productDescription: z.string().optional(),
  createdAt: z.string().optional(),
})

export type PendingProductReview = z.infer<typeof pendingProductReviewSchema>

export const pendingReviewsPaginationSchema = z.object({
  currentPage: z.number(),
  totalPages: z.number(),
  totalCount: z.number(),
  hasMore: z.boolean(),
  hasNextPage: z.boolean(),
  hasPrevPage: z.boolean(),
})

export const pendingProductReviewsResponseSchema = z.object({
  reviews: z.array(pendingProductReviewSchema),
  pagination: pendingReviewsPaginationSchema,
})

export type PendingProductReviewsResponse = z.infer<
  typeof pendingProductReviewsResponseSchema
>

export type ListPendingProductReviewsParams = {
  page?: number
  limit?: number
}

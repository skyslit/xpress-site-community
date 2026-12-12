import { z } from 'zod'
import { paginationSchema } from './collections.schemas'

export const reviewStatusTabSchema = z.enum(['public', 'private', 'pending'])

export const productReviewSchema = z.object({
  _id: z.string(),
  productId: z.string(),
  rating: z.number(),
  title: z.string(),
  review: z.string(),
  fullName: z.string(),
  email: z.string().optional(),
  media: z.array(z.object({ path: z.string() })).default([]),
  status: z.enum(['public', 'private', 'pending']),
  emailVerified: z.boolean(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export type ProductReview = z.infer<typeof productReviewSchema>

export const productReviewsListResponseSchema = z.object({
  reviews: z.array(productReviewSchema),
  pagination: paginationSchema,
  counts: z
    .object({
      public: z.number(),
      private: z.number(),
      pending: z.number(),
    })
    .optional(),
})

export const productReviewResponseSchema = z.object({
  review: productReviewSchema,
})

export type CreateProductReviewPayload = {
  fullName: string
  email: string
  rating: number
  title: string
  review: string
}

export type UpdateProductReviewPayload = {
  fullName: string
  rating: number
  title: string
  review: string
}

import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { getDb } from '../../db'
import { serviceError } from '../store-coupons/schemas'

export const MAX_REVIEW_IMAGES = 3

const FORBIDDEN_UPDATE_FIELDS = new Set([
  'emailVerified',
  'status',
  'media',
  'email',
  'siteId',
  'productId',
  '_id',
  'createdAt',
  'updatedAt',
])

export function buildProductReviewListFilter(
  siteId: string,
  productId: string,
  extra: Record<string, unknown> = {},
) {
  return { siteId, productId, ...extra }
}

export function buildProductReviewByIdFilter(
  siteId: string,
  productId: string,
  reviewId: string,
  extra: Record<string, unknown> = {},
) {
  return { siteId, productId, _id: new ObjectId(reviewId), ...extra }
}

export function serializeReview(review: Record<string, unknown>) {
  return {
    _id: String(review._id),
    productId: review.productId,
    rating: review.rating,
    title: review.title,
    review: review.review,
    fullName: review.fullName,
    email: review.email,
    media: Array.isArray(review.media) ? review.media : [],
    status: review.status,
    emailVerified: review.emailVerified === true,
    productName: typeof review.productName === 'string' ? review.productName : undefined,
    productDescription:
      typeof review.productDescription === 'string' ? review.productDescription : undefined,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  }
}

export function getForbiddenUpdateFields(body: Record<string, unknown>): string[] {
  return Object.keys(body).filter((key) => FORBIDDEN_UPDATE_FIELDS.has(key))
}

export const createProductReviewBodySchema = z.object({
  fullName: z.string().min(1),
  email: z.string().email(),
  rating: z.number().int().min(1).max(5),
  title: z.string().min(1),
  review: z.string(),
})

export const updateProductReviewBodySchema = z.object({
  fullName: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().min(1),
  review: z.string(),
})

export const updateReviewStatusBodySchema = z.object({
  status: z.enum(['public', 'private']),
})

export const listProductReviewsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  statusTab: z.enum(['public', 'private', 'pending']).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  withImages: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  includeCounts: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

export type ReviewMediaItem = {
  path: string
  bytes?: number
}

export function extractReviewMediaPaths(review: Record<string, unknown>): string[] {
  return getReviewMedia(review).map((item) => item.path)
}

/** Preserves `bytes` so quota aggregates stay correct across add/remove. */
export function getReviewMedia(review: Record<string, unknown>): ReviewMediaItem[] {
  if (!Array.isArray(review.media)) return []
  const items: ReviewMediaItem[] = []
  for (const entry of review.media) {
    if (!entry || typeof entry !== 'object') continue
    const path = (entry as { path?: unknown }).path
    if (typeof path !== 'string' || !path) continue
    const bytes = (entry as { bytes?: unknown }).bytes
    items.push({
      path,
      ...(typeof bytes === 'number' && Number.isFinite(bytes) ? { bytes } : {}),
    })
  }
  return items
}

export function canManageReviewPhotos(review: Record<string, unknown>): boolean {
  return review.emailVerified !== true
}

export async function markProductReviewRecalculation(siteId: string, productId: string) {
  await getDb().collection('product_avg_reviews').updateOne(
    { siteId, productId },
    { $set: { needRecalculation: true } },
    { upsert: true },
  )
}

export function assertValidReviewIds(siteId: string, productId: string, reviewId?: string) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }
  if (reviewId !== undefined && !ObjectId.isValid(reviewId)) {
    throw serviceError('Invalid reviewId format', 400)
  }
}

import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../db'
import { adjustSiteMediaUsage } from '../site-media-quota'
import { serviceError } from '../store-coupons/schemas'
import {
  assertValidReviewIds,
  buildProductReviewByIdFilter,
  createProductReviewBodySchema,
  getForbiddenUpdateFields,
  markProductReviewRecalculation,
  serializeReview,
  updateProductReviewBodySchema,
  updateReviewStatusBodySchema,
  getReviewMedia,
  canManageReviewPhotos,
  MAX_REVIEW_IMAGES,
} from './review-utils'
import {
  deleteReviewImageFromBucket,
  deleteReviewImagesFromBucket,
  uploadReviewImageToBucket,
} from './review-image-storage'

async function findProductReview(siteId: string, productId: string, reviewId: string) {
  return getDb().collection('product_reviews').findOne(
    buildProductReviewByIdFilter(siteId, productId, reviewId),
  ) as Promise<Record<string, unknown> | null>
}

export async function updateProductReview(
  siteId: string,
  productId: string,
  reviewId: string,
  body: unknown,
) {
  assertValidReviewIds(siteId, productId, reviewId)

  if (!body || typeof body !== 'object') {
    throw serviceError('Invalid request body', 400)
  }

  const forbiddenFields = getForbiddenUpdateFields(body as Record<string, unknown>)
  if (forbiddenFields.length > 0) {
    throw serviceError(`These fields cannot be updated: ${forbiddenFields.join(', ')}`, 400)
  }

  const existingReview = await findProductReview(siteId, productId, reviewId)
  if (!existingReview) {
    throw serviceError('Review not found', 404)
  }
  if (existingReview.emailVerified === true) {
    throw serviceError('Only reviews with unverified email can be edited', 403)
  }

  const input = updateProductReviewBodySchema.parse(body)
  const now = moment().utc().toDate()

  const result = await getDb().collection('product_reviews').findOneAndUpdate(
    buildProductReviewByIdFilter(siteId, productId, reviewId, { emailVerified: { $ne: true } }),
    {
      $set: {
        fullName: input.fullName.trim(),
        rating: input.rating,
        title: input.title.trim(),
        review: input.review,
        updatedAt: now,
      },
    },
    { returnDocument: 'after' },
  )

  if (!result) {
    throw serviceError('Review not found or cannot be edited', 404)
  }

  await markProductReviewRecalculation(siteId, productId)
  return { review: serializeReview(result as Record<string, unknown>) }
}

export async function deleteProductReview(siteId: string, productId: string, reviewId: string) {
  assertValidReviewIds(siteId, productId, reviewId)

  const existingReview = await findProductReview(siteId, productId, reviewId)
  if (!existingReview) {
    throw serviceError('Review not found', 404)
  }

  const mediaItems = getReviewMedia(existingReview)
  const mediaPaths = mediaItems.map((item) => item.path)
  const billedBytes = mediaItems.reduce(
    (sum, item) =>
      sum +
      (typeof item.bytes === 'number' && Number.isFinite(item.bytes)
        ? item.bytes
        : 0),
    0,
  )
  const deleteResult = await getDb().collection('product_reviews').deleteOne(
    buildProductReviewByIdFilter(siteId, productId, reviewId),
  )

  if (deleteResult.deletedCount === 0) {
    throw serviceError('Review not found', 404)
  }

  await deleteReviewImagesFromBucket(mediaPaths)
  if (mediaItems.length > 0) {
    await adjustSiteMediaUsage(siteId, 'reviews', {
      bytes: -billedBytes,
      count: -mediaItems.length,
    })
  }
  await markProductReviewRecalculation(siteId, productId)
  return { success: true as const }
}

export async function updateProductReviewStatus(
  siteId: string,
  productId: string,
  reviewId: string,
  body: unknown,
) {
  assertValidReviewIds(siteId, productId, reviewId)

  if (!body || typeof body !== 'object') {
    throw serviceError('Invalid request body', 400)
  }

  const extraFields = Object.keys(body as Record<string, unknown>).filter((key) => key !== 'status')
  if (extraFields.length > 0) {
    throw serviceError(
      `Only status can be updated. Unexpected fields: ${extraFields.join(', ')}`,
      400,
    )
  }

  const input = updateReviewStatusBodySchema.parse(body)
  const existingReview = await findProductReview(siteId, productId, reviewId)
  if (!existingReview) {
    throw serviceError('Review not found', 404)
  }

  if (existingReview.status === input.status) {
    return { review: serializeReview(existingReview) }
  }

  const now = moment().utc().toDate()
  const result = await getDb().collection('product_reviews').findOneAndUpdate(
    buildProductReviewByIdFilter(siteId, productId, reviewId),
    { $set: { status: input.status, updatedAt: now } },
    { returnDocument: 'after' },
  )

  if (!result) {
    throw serviceError('Review not found', 404)
  }

  await markProductReviewRecalculation(siteId, productId)
  return { review: serializeReview(result as Record<string, unknown>) }
}

export async function addProductReviewPhoto(
  siteId: string,
  productId: string,
  reviewId: string,
  fileBuffer: Buffer,
) {
  assertValidReviewIds(siteId, productId, reviewId)

  const existingReview = await findProductReview(siteId, productId, reviewId)
  if (!existingReview) {
    throw serviceError('Review not found', 404)
  }
  if (!canManageReviewPhotos(existingReview)) {
    throw serviceError('Photos cannot be changed on verified reviews', 403)
  }

  const currentMedia = getReviewMedia(existingReview)
  if (currentMedia.length >= MAX_REVIEW_IMAGES) {
    throw serviceError(`You can upload up to ${MAX_REVIEW_IMAGES} images.`, 400)
  }

  let uploadedPath: string | null = null
  let mediaCommitted = false
  try {
    const uploaded = await uploadReviewImageToBucket(siteId, fileBuffer)
    uploadedPath = uploaded.path
    const now = moment().utc().toDate()
    const updatedMedia = [
      ...currentMedia,
      { path: uploaded.path, bytes: uploaded.bytes },
    ]

    const result = await getDb().collection('product_reviews').findOneAndUpdate(
      buildProductReviewByIdFilter(siteId, productId, reviewId, { emailVerified: { $ne: true } }),
      { $set: { media: updatedMedia, updatedAt: now } },
      { returnDocument: 'after' },
    )

    if (!result) {
      await deleteReviewImageFromBucket(uploaded.path)
      throw serviceError('Review not found', 404)
    }

    mediaCommitted = true
    await adjustSiteMediaUsage(siteId, 'reviews', {
      bytes: uploaded.bytes,
      count: 1,
    })
    return { review: serializeReview(result as Record<string, unknown>) }
  } catch (error) {
    // Only roll back S3 when the review media array was not updated.
    if (uploadedPath && !mediaCommitted) {
      await deleteReviewImageFromBucket(uploadedPath)
    }
    throw error
  }
}

export async function removeProductReviewPhoto(
  siteId: string,
  productId: string,
  reviewId: string,
  photoPath: string,
) {
  assertValidReviewIds(siteId, productId, reviewId)

  const trimmedPath = photoPath.trim()
  if (!trimmedPath) {
    throw serviceError('photoPath is required', 400)
  }

  const existingReview = await findProductReview(siteId, productId, reviewId)
  if (!existingReview) {
    throw serviceError('Review not found', 404)
  }
  if (!canManageReviewPhotos(existingReview)) {
    throw serviceError('Photos cannot be changed on verified reviews', 403)
  }

  const currentMedia = getReviewMedia(existingReview)
  if (!currentMedia.some((item) => item.path === trimmedPath)) {
    throw serviceError('Photo not found on this review.', 404)
  }

  const removed = currentMedia.find((item) => item.path === trimmedPath)
  const billedBytes =
    typeof removed?.bytes === 'number' && Number.isFinite(removed.bytes)
      ? removed.bytes
      : 0
  const updatedMedia = currentMedia.filter((item) => item.path !== trimmedPath)
  const now = moment().utc().toDate()

  const result = await getDb().collection('product_reviews').findOneAndUpdate(
    buildProductReviewByIdFilter(siteId, productId, reviewId, { emailVerified: { $ne: true } }),
    { $set: { media: updatedMedia, updatedAt: now } },
    { returnDocument: 'after' },
  )

  if (!result) {
    throw serviceError('Review not found', 404)
  }

  await deleteReviewImageFromBucket(trimmedPath)
  await adjustSiteMediaUsage(siteId, 'reviews', {
    bytes: -billedBytes,
    count: -1,
  })
  return { review: serializeReview(result as Record<string, unknown>) }
}

export async function createProductReview(siteId: string, productId: string, body: unknown) {
  assertValidReviewIds(siteId, productId)
  const input = createProductReviewBodySchema.parse(body)
  const db = getDb()

  const product = await db.collection('products').findOne({
    siteId,
    _id: new ObjectId(productId),
  })

  if (!product) {
    throw serviceError('Product not found', 404)
  }

  const now = moment().utc().toDate()
  const reviewDocument = {
    siteId,
    productId,
    fullName: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    rating: input.rating,
    title: input.title.trim(),
    review: input.review,
    media: [],
    status: 'public',
    emailVerified: false,
    createdAt: now,
    updatedAt: now,
    productName: product.name,
    productDescription: product.description,
  }

  const insertResult = await db.collection('product_reviews').insertOne(reviewDocument)
  await markProductReviewRecalculation(siteId, productId)

  return {
    review: serializeReview({
      ...reviewDocument,
      _id: insertResult.insertedId,
    } as Record<string, unknown>),
  }
}

export { listProductReviews } from './list-product-reviews'
export { listPendingProductReviews } from './list-pending-reviews'

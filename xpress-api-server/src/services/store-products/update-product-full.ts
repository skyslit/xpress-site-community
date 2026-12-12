import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { syncDigitalProductAvailability } from './digital-product-availability'
import { getProduct } from './get-product'
import { findOtherProductWithCode } from './product-code'
import { uniqueSlugForName } from './slug-utils'
import { enqueueSyncProductBrands } from './sync-product-brands'
import {
  PRODUCT_OVERRIDE_UNSET_FIELDS,
  parseUpdateProductFullBody,
  serviceError,
} from './schemas'
import { assertProductVideosReady } from './assert-product-videos'
import {
  normalizeProductMediaFields,
  resolveProductMediaFromDoc,
} from './product-media'

const IMMUTABLE_FIELDS = new Set([
  'slug',
  'rating',
  'reviews',
  'customerRatings',
  'totalViews',
  'totalAddedToCart',
  'totalPurchases',
  'restrictPublish',
  'restrictPublishReason',
  'linkedCategories',
  'hideProductPriceGlobally',
  'createdAt',
  'siteId',
  'isDigital',
])

const ALLOWED_UNSET_FIELDS = new Set<string>(PRODUCT_OVERRIDE_UNSET_FIELDS)

export async function updateProductFull(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = parseUpdateProductFullBody(body)
  const { productId, unpublished, unsetFields, syncSlugFromName, ...updateData } = input
  const isUnpublished = unpublished === true
  const collectionName = isUnpublished ? 'unpublishedProducts' : 'products'

  const db = getDb()
  const collection = db.collection(collectionName)

  const existingProduct = await collection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!existingProduct) {
    throw serviceError('Product not found or does not belong to this site', 404)
  }

  if (updateData.productCode !== undefined) {
    const trimmedProductCode =
      typeof updateData.productCode === 'string' ? updateData.productCode.trim() : ''
    if (trimmedProductCode) {
      const existingWithCode = await findOtherProductWithCode(
        siteId,
        trimmedProductCode,
        productId,
      )
      if (existingWithCode) {
        throw serviceError(
          'This product code is already used by another product in this store.',
          400,
        )
      }
    }
  }

  const unsetPayload: Record<string, ''> = {}
  for (const field of unsetFields ?? []) {
    if (ALLOWED_UNSET_FIELDS.has(field)) {
      unsetPayload[field] = ''
      delete (updateData as Record<string, unknown>)[field]
    }
  }

  const updateFields: Record<string, unknown> = {
    ...updateData,
    updatedAt: moment().utc().toDate(),
  }

  for (const key of Object.keys(updateFields)) {
    if (updateFields[key] === undefined || IMMUTABLE_FIELDS.has(key)) {
      delete updateFields[key]
    }
  }

  if (
    updateFields.media !== undefined ||
    updateFields.images !== undefined ||
    updateFields.imageOptions !== undefined
  ) {
    const mediaFields = normalizeProductMediaFields(
      {
        media: updateFields.media as Parameters<typeof normalizeProductMediaFields>[0]['media'],
        images: updateFields.images as string[] | undefined,
        imageOptions: updateFields.imageOptions as
          | Array<{ imageId: string; fitMode?: 'cover' | 'fit' }>
          | undefined,
      },
      updateFields.media === undefined
        ? {
            existingMedia: resolveProductMediaFromDoc(
              existingProduct as Record<string, unknown>,
            ),
          }
        : undefined,
    )
    await assertProductVideosReady(siteId, mediaFields.media)
    updateFields.media = mediaFields.media
    updateFields.images = mediaFields.images
    updateFields.imageOptions = mediaFields.imageOptions
  }

  if (syncSlugFromName) {
    const nameForSlug =
      typeof updateFields.name === 'string' ? updateFields.name.trim() : ''
    if (!nameForSlug) {
      throw serviceError('name is required to sync slug from name', 400)
    }
    updateFields.slug = await uniqueSlugForName(siteId, nameForSlug, {
      excludeProductId: productId,
      collectionName,
    })
  }

  const willBeDigital = existingProduct.isDigital === true
  if (willBeDigital) {
    delete updateFields.inStock
    delete updateFields.stockCount
    updateFields.hasProductOptions = false
    updateFields.productOptions = []
    updateFields.isCustomisable = false
    updateFields.customisationRequired = false
    updateFields.minPurchaseQtyEnabled = false
    updateFields.minPurchaseQty = null
  }

  const updateQuery: Record<string, unknown> = {}
  if (Object.keys(updateFields).length > 0) {
    updateQuery.$set = updateFields
  }
  if (Object.keys(unsetPayload).length > 0) {
    updateQuery.$unset = unsetPayload
  }

  if (Object.keys(updateQuery).length === 0) {
    throw serviceError('No valid update fields provided', 400)
  }

  const result = await collection.updateOne(
    { _id: new ObjectId(productId), siteId },
    updateQuery,
  )

  if (result.matchedCount === 0) {
    throw serviceError('Product not found', 404)
  }

  if (willBeDigital) {
    await syncDigitalProductAvailability(siteId, productId)
  }

  await enqueueSyncProductBrands(siteId)

  return getProduct(siteId, productId, { unpublished: isUnpublished })
}

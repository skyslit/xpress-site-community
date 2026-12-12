import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { normalizeProductMediaFields } from './product-media'
import { parseDuplicateProductBody, serviceError } from './schemas'
import { uniqueSlugForName } from './slug-utils'

const FIELDS_TO_OMIT = new Set([
  '_id',
  'slug',
  'name',
  'productCode',
  'rating',
  'reviews',
  'customerRatings',
  'totalViews',
  'totalAddedToCart',
  'totalPurchases',
  'restrictPublish',
  'restrictPublishReason',
  'linkedCategories',
  'createdAt',
  'updatedAt',
])

export async function duplicateProduct(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = parseDuplicateProductBody(body)
  const { productId, name } = input
  const trimmedName = name.trim()

  const db = getDb()
  const collection = db.collection('products')

  const source = await collection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!source) {
    throw serviceError('Product not found or does not belong to this site', 404)
  }

  const slug = await uniqueSlugForName(siteId, trimmedName)
  const now = moment().utc().toDate()
  const duplicatedProduct: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(source)) {
    if (FIELDS_TO_OMIT.has(key)) continue
    duplicatedProduct[key] = value
  }

  duplicatedProduct.siteId = siteId
  duplicatedProduct.name = trimmedName
  duplicatedProduct.slug = slug
  duplicatedProduct.productCode = ''
  duplicatedProduct.rating = 0
  duplicatedProduct.reviews = 0
  duplicatedProduct.customerRatings = {
    avgRating: 0,
    totalReviews: 0,
    one: 0,
    two: 0,
    three: 0,
    four: 0,
    five: 0,
  }
  duplicatedProduct.totalViews = 0
  duplicatedProduct.totalAddedToCart = 0
  duplicatedProduct.totalPurchases = 0
  duplicatedProduct.createdAt = now
  duplicatedProduct.updatedAt = now

  const mediaFields = normalizeProductMediaFields({
    media: Array.isArray(duplicatedProduct.media)
      ? (duplicatedProduct.media as Parameters<typeof normalizeProductMediaFields>[0]['media'])
      : undefined,
    images: duplicatedProduct.images as string[] | undefined,
    imageOptions: duplicatedProduct.imageOptions as
      | Array<{ imageId: string; fitMode?: 'cover' | 'fit' }>
      | undefined,
  })
  duplicatedProduct.media = mediaFields.media
  duplicatedProduct.images = mediaFields.images
  duplicatedProduct.imageOptions = mediaFields.imageOptions

  const { insertedId } = await collection.insertOne(duplicatedProduct)

  return { ...duplicatedProduct, _id: insertedId }
}

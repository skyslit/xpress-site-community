import moment from 'moment'
import { ObjectId } from 'mongodb'
import { kebabCase } from 'case-anything'
import { getDb } from '../../db'
import { parseUpdateProductSlugBody, serviceError } from './schemas'

export async function updateProductSlug(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = parseUpdateProductSlugBody(body)
  const { productId, slug } = input
  const normalizedSlug = kebabCase(slug.trim())

  if (!normalizedSlug || !/^[a-z0-9-]+$/.test(normalizedSlug)) {
    throw serviceError('Slug can only contain lowercase letters, numbers, and hyphens', 400)
  }

  const db = getDb()
  const collection = db.collection('products')

  const existingProduct = await collection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!existingProduct) {
    throw serviceError('Product not found or does not belong to this site', 404)
  }

  const existingProductWithSlug = await collection.findOne({
    siteId,
    slug: normalizedSlug,
    _id: { $ne: new ObjectId(productId) },
  })

  if (existingProductWithSlug) {
    throw serviceError('Slug already exists. Please choose a different slug.', 409)
  }

  const result = await collection.updateOne(
    { _id: new ObjectId(productId), siteId },
    {
      $set: {
        slug: normalizedSlug,
        updatedAt: moment().utc().toDate(),
      },
    },
  )

  if (result.matchedCount === 0) {
    throw serviceError('Product not found', 404)
  }

  return {
    success: true as const,
    slug: normalizedSlug,
  }
}

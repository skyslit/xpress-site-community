import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getProduct } from './get-product'
import { serviceError } from './schemas'

export async function publishUnpublishedProduct(siteId: string, productId: string) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const db = getDb()
  const unpublishedCollection = db.collection('unpublishedProducts')
  const productsCollection = db.collection('products')

  const unpublishedProduct = await unpublishedCollection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!unpublishedProduct) {
    throw serviceError('Unpublished product not found', 404)
  }

  if (unpublishedProduct.restrictPublish === true) {
    const reason =
      (typeof unpublishedProduct.restrictPublishReason === 'string'
        ? unpublishedProduct.restrictPublishReason.trim()
        : '') ||
      'This product cannot be published right now. Please contact support.'
    throw serviceError(reason, 403)
  }

  if (unpublishedProduct.slug) {
    const slugConflict = await productsCollection.findOne({
      siteId,
      slug: unpublishedProduct.slug,
      _id: { $ne: new ObjectId(productId) },
    })
    if (slugConflict) {
      throw serviceError(
        'Slug already exists on another product. Update the product before publishing.',
        409,
      )
    }
  }

  const productToPublish = {
    ...unpublishedProduct,
    updatedAt: moment().utc().toDate(),
  }
  delete (productToPublish as Record<string, unknown>).restrictPublish
  delete (productToPublish as Record<string, unknown>).restrictPublishReason

  await productsCollection.replaceOne(
    { _id: unpublishedProduct._id },
    productToPublish,
    { upsert: true },
  )

  await unpublishedCollection.deleteOne({
    _id: new ObjectId(productId),
    siteId,
  })

  const product = await getProduct(siteId, productId)
  return {
    success: true as const,
    message: 'Product published successfully',
    product,
  }
}

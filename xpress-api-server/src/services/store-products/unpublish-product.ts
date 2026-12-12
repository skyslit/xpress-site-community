import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { findOffersUsingProduct } from './delete-product'
import { runProductDeleteSideEffects } from './product-delete-side-effects'
import { serviceError } from './schemas'

export async function unpublishProduct(siteId: string, productId: string) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const db = getDb()
  const productsCollection = db.collection('products')
  const unpublishedProductsCollection = db.collection('unpublishedProducts')

  const existingProduct = await productsCollection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!existingProduct) {
    throw serviceError('Product not found or does not belong to this site', 404)
  }

  const offers = await findOffersUsingProduct(db, siteId, productId)
  if (offers.length > 0) {
    return {
      success: false as const,
      blockedByOffers: true as const,
      offers,
    }
  }

  await unpublishedProductsCollection.replaceOne(
    { _id: existingProduct._id },
    existingProduct,
    { upsert: true },
  )

  await runProductDeleteSideEffects(db, siteId, productId, { softDelete: true })

  const result = await productsCollection.deleteOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (result.deletedCount === 0) {
    throw serviceError('Product not found', 404)
  }

  return {
    success: true as const,
    blockedByOffers: false as const,
    softDeleted: true,
  }
}

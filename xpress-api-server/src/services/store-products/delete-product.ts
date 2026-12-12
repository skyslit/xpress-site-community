import { ObjectId, type Db } from 'mongodb'
import { getDb } from '../../db'
import { runProductDeleteSideEffects } from './product-delete-side-effects'
import { serviceError } from './schemas'

export type ProductDeleteBlockedOffer = {
  _id: string
  name: string
  type: string
}

export async function findOffersUsingProduct(
  db: Db,
  siteId: string,
  productId: string,
): Promise<ProductDeleteBlockedOffer[]> {
  const docs = await db
    .collection('store-offers')
    .find(
      { siteId, 'products.productId': productId },
      { projection: { name: 1, type: 1 } },
    )
    .toArray()

  return docs.map((doc) => ({
    _id: String(doc._id),
    name: typeof doc.name === 'string' && doc.name.trim() ? doc.name.trim() : 'Offer',
    type: typeof doc.type === 'string' && doc.type.trim() ? doc.type.trim() : 'combo',
  }))
}

export async function deleteProduct(siteId: string, productId: string) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const db = getDb()
  const productsCollection = db.collection('products')
  const unpublishedProductsCollection = db.collection('unpublishedProducts')

  const existingProduct =
    (await productsCollection.findOne({ _id: new ObjectId(productId), siteId })) ||
    (await unpublishedProductsCollection.findOne({ _id: new ObjectId(productId), siteId }))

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

  const sideEffects = await runProductDeleteSideEffects(db, siteId, productId, {
    softDelete: false,
  })

  await productsCollection.deleteOne({ _id: new ObjectId(productId), siteId })
  await unpublishedProductsCollection.deleteOne({ _id: new ObjectId(productId), siteId })

  const remainingProducts = await productsCollection.countDocuments({ siteId })

  return {
    success: true as const,
    blockedByOffers: false as const,
    remainingProducts,
    ...sideEffects,
  }
}

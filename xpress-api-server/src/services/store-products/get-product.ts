import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { findProductMetrics, overlayProductMetrics } from './product-metrics'
import { resolveProductMediaFromDoc } from './product-media'
import { serviceError } from './schemas'

export async function getProduct(
  siteId: string,
  productId: string,
  options?: { unpublished?: boolean },
) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const db = getDb()
  const collection = db.collection(options?.unpublished ? 'unpublishedProducts' : 'products')

  const product = await collection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!product) {
    throw serviceError('Product not found', 404)
  }

  const metrics = await findProductMetrics(db, siteId, productId)
  const withMetrics = overlayProductMetrics(product, metrics) as Record<string, unknown>
  return {
    ...withMetrics,
    media: resolveProductMediaFromDoc(withMetrics),
  }
}

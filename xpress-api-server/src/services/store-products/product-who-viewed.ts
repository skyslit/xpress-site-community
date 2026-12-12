import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { findProductMetrics, overlayProductMetrics } from './product-metrics'
import { serviceError } from './schemas'

export type ProductWhoViewedMetric =
  | 'product-views'
  | 'product-add-to-cart'
  | 'product-purchase'

const METRIC_CONFIG: Record<
  ProductWhoViewedMetric,
  { collection: string; countField: 'totalViews' | 'totalAddedToCart' | 'totalPurchases' }
> = {
  'product-views': { collection: 'analytics_product_views', countField: 'totalViews' },
  'product-add-to-cart': { collection: 'analytics_added_to_cart', countField: 'totalAddedToCart' },
  'product-purchase': { collection: 'analytics_product_orders', countField: 'totalPurchases' },
}

export async function getProductWhoViewed(
  siteId: string,
  productId: string,
  metric: ProductWhoViewedMetric,
) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const config = METRIC_CONFIG[metric]
  if (!config) {
    throw serviceError('Invalid metric', 400)
  }

  const db = getDb()
  const productDoc = await db.collection('products').findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!productDoc) {
    throw serviceError('Product not found', 404)
  }

  const metrics = await findProductMetrics(db, siteId, productId)
  const product = overlayProductMetrics(
    { ...productDoc, _id: productDoc._id },
    metrics,
  ) as Record<string, unknown>

  const totalCount =
    typeof product[config.countField] === 'number' ? (product[config.countField] as number) : 0

  const items = await db
    .collection(config.collection)
    .find({ productId, siteId })
    .limit(100)
    .toArray()

  const users = items.map((item) => ({
    instagramUserName:
      typeof item.instagramUserName === 'string' ? item.instagramUserName : null,
  }))

  return {
    totalCount,
    users,
  }
}

import type { Db } from 'mongodb'

type ProductMetricsFields = {
  totalViews?: number
  totalAddedToCart?: number
}

export function overlayProductMetrics<T extends object>(
  product: T,
  metrics: ProductMetricsFields | undefined,
): T & ProductMetricsFields {
  if (!metrics) return product
  return {
    ...product,
    totalViews: metrics.totalViews,
    totalAddedToCart: metrics.totalAddedToCart,
  }
}

export async function findProductMetrics(
  db: Db,
  siteId: string,
  productId: string,
): Promise<ProductMetricsFields | null> {
  const doc = await db.collection('product_metrics').findOne(
    { siteId, productId },
    { projection: { totalViews: 1, totalAddedToCart: 1 } },
  )
  if (!doc) return null
  return {
    totalViews: doc.totalViews as number | undefined,
    totalAddedToCart: doc.totalAddedToCart as number | undefined,
  }
}

export async function findProductMetricsMap(
  db: Db,
  siteId: string,
  productIds: string[],
): Promise<Map<string, ProductMetricsFields>> {
  const map = new Map<string, ProductMetricsFields>()
  if (productIds.length === 0) return map

  const docs = await db
    .collection('product_metrics')
    .find(
      { siteId, productId: { $in: productIds } },
      { projection: { productId: 1, totalViews: 1, totalAddedToCart: 1 } },
    )
    .toArray()

  for (const doc of docs) {
    map.set(String(doc.productId), {
      totalViews: doc.totalViews as number | undefined,
      totalAddedToCart: doc.totalAddedToCart as number | undefined,
    })
  }
  return map
}

import { isStockOnlyUpdateBody } from './schemas'
import { updateProductFull } from './update-product-full'
import { updateProductStock } from './update-product-stock'

export async function updateProduct(siteId: string, body: unknown) {
  if (isStockOnlyUpdateBody(body)) {
    return updateProductStock(siteId, body)
  }
  return updateProductFull(siteId, body)
}

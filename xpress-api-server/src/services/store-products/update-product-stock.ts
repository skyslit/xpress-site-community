import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getProduct } from './get-product'
import { enqueueSyncProductBrands } from './sync-product-brands'
import { parseUpdateProductStockBody, serviceError } from './schemas'

export async function updateProductStock(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = parseUpdateProductStockBody(body)
  const { productId, unpublished, ...updateData } = input
  const isUnpublished = unpublished === true

  const db = getDb()
  const collection = db.collection(isUnpublished ? 'unpublishedProducts' : 'products')

  const existingProduct = await collection.findOne({
    _id: new ObjectId(productId),
    siteId,
  })

  if (!existingProduct) {
    throw serviceError('Product not found or does not belong to this site', 404)
  }

  if (existingProduct.isDigital === true) {
    throw serviceError('Stock cannot be updated for digital products', 400)
  }

  const updateFields: Record<string, unknown> = {
    updatedAt: moment().utc().toDate(),
  }

  if (updateData.stockCount !== undefined) {
    if (typeof updateData.stockCount !== 'number' || updateData.stockCount < 0) {
      throw serviceError('stockCount must be a non-negative number', 400)
    }
    updateFields.stockCount = updateData.stockCount
  }

  if (updateData.inStock !== undefined) {
    updateFields.inStock = updateData.inStock
  }

  if (updateData.productOptions !== undefined) {
    updateFields.productOptions = updateData.productOptions
    updateFields.hasProductOptions = updateData.productOptions.length > 0
  }

  const result = await collection.updateOne(
    { _id: new ObjectId(productId), siteId },
    { $set: updateFields },
  )

  if (result.matchedCount === 0) {
    throw serviceError('Product not found', 404)
  }

  await enqueueSyncProductBrands(siteId)

  return getProduct(siteId, productId, { unpublished: isUnpublished })
}

import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../db'

type StockSyncMode = 'increase' | 'decrease'

type OrderItem = {
  productId?: string
  quantity?: number
  extras?: {
    optionSlug?: string
    optionTitle?: string
  }
}

function findMatchingOption(productOptions: Record<string, unknown>[], item: OrderItem) {
  if (!Array.isArray(productOptions) || productOptions.length === 0) return null

  if (item.extras?.optionSlug) {
    const bySlug = productOptions.find((opt) => opt.slug === item.extras?.optionSlug)
    if (bySlug) return bySlug
  }

  if (item.extras?.optionTitle) {
    const byTitle = productOptions.find((opt) => opt.title === item.extras?.optionTitle)
    if (byTitle) return byTitle
  }

  return productOptions[0]
}

export async function syncOrderItemsStock(siteId: string, items: unknown, mode: StockSyncMode) {
  if (!siteId || !Array.isArray(items) || items.length === 0) return

  const db = getDb()
  const productsCollection = db.collection('products')

  for (const rawItem of items) {
    const item = rawItem as OrderItem

    try {
      if (!item?.productId || !ObjectId.isValid(item.productId)) continue

      const quantity = Number(item.quantity) || 0
      if (quantity <= 0) continue

      const productId = new ObjectId(item.productId)
      const product = await productsCollection.findOne({ _id: productId, siteId })

      if (
        !product ||
        !Array.isArray(product.productOptions) ||
        product.productOptions.length === 0
      ) {
        continue
      }

      if (product.isDigital === true) continue

      const optionToUpdate = findMatchingOption(product.productOptions, item)
      if (!optionToUpdate) continue

      const currentStock = Number(optionToUpdate.stock) || 0
      const nextStock = mode === 'increase' ? currentStock + quantity : currentStock - quantity
      const optionInStock = nextStock > 0

      const updatedProductOptions = product.productOptions.map((opt: Record<string, unknown>) => {
        if (opt.slug === optionToUpdate.slug) {
          return {
            ...opt,
            stock: nextStock,
            inStock: optionInStock,
          }
        }
        return opt
      })

      const rootInStock = updatedProductOptions.some(
        (opt: Record<string, unknown>) =>
          Boolean(opt?.inStock) && (Number(opt?.stock) || 0) > 0,
      )

      await productsCollection.updateOne(
        { _id: productId, siteId },
        {
          $set: {
            productOptions: updatedProductOptions,
            inStock: rootInStock,
            updatedAt: moment().utc().toDate(),
          },
        },
      )
    } catch (error) {
      console.error(`Failed to ${mode} stock for product ${item?.productId}:`, error)
    }
  }
}

export async function resyncStockForDeletedOrder(order: Record<string, unknown>) {
  if (!order?.siteId || !Array.isArray(order?.items) || order.items.length === 0) return
  await syncOrderItemsStock(String(order.siteId), order.items, 'increase')
}

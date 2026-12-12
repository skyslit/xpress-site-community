import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serviceError } from '../store-coupons/schemas'
import { resyncStockForDeletedOrder } from './stock-sync'

export async function deleteOrder(siteId: string, orderId: string) {
  if (!ObjectId.isValid(orderId)) {
    throw serviceError('Invalid Order ID format', 400)
  }

  const db = getDb()
  const result = await db.collection('orders').findOneAndDelete({
    _id: new ObjectId(orderId),
    siteId,
  })

  if (!result) {
    throw serviceError('Order not found', 404)
  }

  await resyncStockForDeletedOrder(result)

  return { success: true }
}

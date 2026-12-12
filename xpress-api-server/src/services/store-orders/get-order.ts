import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serviceError } from '../store-coupons/schemas'

export async function getOrder(siteId: string, orderId: string) {
  if (!ObjectId.isValid(orderId)) {
    throw serviceError('Invalid Order ID format', 400)
  }

  const order = await getDb().collection('orders').findOne({
    _id: new ObjectId(orderId),
    siteId,
  })

  if (!order) {
    throw serviceError('Order not found', 404)
  }

  if (order.status === 'pending') {
    throw serviceError('Order not found', 404)
  }

  return { order }
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serviceError } from '../store-coupons/schemas'

export async function updateOrderShipping(
  siteId: string,
  orderId: string,
  input: { courier?: string | null; trackingId?: string | null },
) {
  if (!ObjectId.isValid(orderId)) {
    throw serviceError('Invalid Order ID format', 400)
  }

  const shippingSettings: Record<string, string> = {}
  if (input.courier !== undefined) {
    shippingSettings.courier = input.courier ?? ''
  }
  if (input.trackingId !== undefined) {
    shippingSettings.trackingId = input.trackingId ?? ''
  }

  if (Object.keys(shippingSettings).length === 0) {
    throw serviceError('At least one of courier or trackingId is required', 400)
  }

  const updatedAt = new Date()
  const result = await getDb()
    .collection('orders')
    .updateOne(
      { _id: new ObjectId(orderId), siteId },
      {
        $set: {
          shippingSettings,
          updatedAt,
        },
      },
    )

  if (result.matchedCount === 0) {
    throw serviceError('Order not found', 404)
  }

  return {
    success: true,
    shippingSettings,
    updatedAt: updatedAt.toISOString(),
  }
}

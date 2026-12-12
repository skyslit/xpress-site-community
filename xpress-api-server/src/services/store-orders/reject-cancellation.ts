import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { notifyOrderWhatsApp } from '../../lib/order-whatsapp'
import { serviceError } from '../store-coupons/schemas'
import { sendCancellationRejectionEmail } from './order-email'

export async function rejectOrderCancellation(
  siteId: string,
  orderId: string,
  input: { rejectionReason: string; rejectionReasonId?: string },
) {
  const trimmedReason = String(input.rejectionReason || '').trim()
  if (!trimmedReason) {
    throw serviceError('Rejection reason is required', 400)
  }

  if (!ObjectId.isValid(orderId)) {
    throw serviceError('Invalid Order ID format', 400)
  }

  const db = getDb()
  const ordersCollection = db.collection('orders')

  const order = await ordersCollection.findOne({ _id: new ObjectId(orderId), siteId })
  if (!order) {
    throw serviceError('Order not found', 404)
  }

  if (order.requestedCancellation !== true || order.status === 'cancelled') {
    throw serviceError('This order does not have a pending cancellation request', 400)
  }

  const updatedAt = new Date()

  const result = await ordersCollection.updateOne(
    { _id: new ObjectId(orderId), siteId },
    {
      $set: {
        requestedCancellation: false,
        cancellationRequestedAt: null,
        cancellationRejectionReason: trimmedReason,
        cancellationRejectionReasonId: input.rejectionReasonId || null,
        cancellationRejectedAt: updatedAt,
        updatedAt,
      },
    },
  )

  if (result.matchedCount === 0) {
    throw serviceError('Order not found or not authorized', 404)
  }

  const origin = String(order.origin || '').trim()
  if (origin) {
    try {
      await sendCancellationRejectionEmail({
        orderId,
        siteId,
        origin,
        rejectionReason: trimmedReason,
      })
    } catch (emailError) {
      console.error('Failed to send cancellation rejection email:', emailError)
    }
  } else {
    console.warn(
      `[reject-cancellation] Skipping email: missing order origin. orderId=${orderId}, siteId=${siteId}`,
    )
  }

  void notifyOrderWhatsApp({
    siteId,
    orderId,
    event: 'cancel_rejected',
  })

  return {
    message: 'Cancellation request rejected',
    updatedAt: updatedAt.toISOString(),
    cancellationRejectedAt: updatedAt.toISOString(),
  }
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import {
  notifyOrderWhatsApp,
  type OrderWhatsAppEvent,
} from '../../lib/order-whatsapp'
import { serviceError } from '../store-coupons/schemas'
import { sendDigitalDownloadEmail } from './order-digital-assets'
import { sendOrderStatusEmail } from './order-email'
import {
  getOrderStatusTransitionError,
  normalizeOrderStatus,
} from './order-status-transitions'
import { syncOrderItemsStock } from './stock-sync'

const WHATSAPP_STATUS_EVENTS = new Set<OrderWhatsAppEvent>([
  'placed',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
])

const STATUSES_THAT_RESERVE_STOCK = ['placed', 'confirmed', 'shipped', 'delivered']

function normalizedOrderCouponCode(order: Record<string, unknown>): string {
  const pricing = order.pricing as { couponCode?: string } | undefined
  return String(pricing?.couponCode ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

async function adjustCouponUsesCount(
  siteId: string,
  order: Record<string, unknown>,
  delta: 1 | -1,
): Promise<void> {
  try {
    const code = normalizedOrderCouponCode(order)
    if (!code) return

    const db = getDb()
    const coupon = await db.collection('store-coupons').findOne(
      { siteId, code },
      { projection: { _id: 1 } },
    )
    if (!coupon?._id) {
      console.warn('Order status coupon sync skipped: coupon not found', {
        siteId,
        orderId: String(order._id ?? ''),
        code,
      })
      return
    }

    await db.collection('store-coupons').updateOne({ siteId, _id: coupon._id }, [
      {
        $set: {
          usesCount: {
            $max: [0, { $add: [{ $ifNull: ['$usesCount', 0] }, delta] }],
          },
        },
      },
    ])
  } catch (error) {
    console.error('Order status coupon usesCount sync failed:', {
      siteId,
      orderId: String(order._id ?? ''),
      delta,
      error,
    })
  }
}

export async function updateOrderStatus(
  siteId: string,
  orderId: string,
  input: { status?: string; paymentStatus?: string },
) {
  const { status, paymentStatus } = input

  if (!status && !paymentStatus) {
    throw serviceError('Either status or paymentStatus is required', 400)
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

  const previousStatus = normalizeOrderStatus(order.status)
  const previousPaymentStatus = String(order.paymentStatus ?? '')
    .trim()
    .toLowerCase()
  const nextStatus = status ? normalizeOrderStatus(status) : null
  const nextPaymentStatus = paymentStatus
    ? String(paymentStatus).trim().toLowerCase()
    : null

  if (nextStatus) {
    const transitionError = getOrderStatusTransitionError(previousStatus, nextStatus)
    if (transitionError) {
      throw serviceError(transitionError, 400)
    }
  }

  const statusUnchanged = Boolean(nextStatus) && nextStatus === previousStatus
  const paymentUnchanged =
    Boolean(nextPaymentStatus) && nextPaymentStatus === previousPaymentStatus
  const onlyNoOpUpdates =
    (!nextStatus || statusUnchanged) && (!nextPaymentStatus || paymentUnchanged)

  if (onlyNoOpUpdates) {
    return {
      message: 'Status unchanged',
      updatedAt: (order.updatedAt instanceof Date
        ? order.updatedAt
        : new Date()
      ).toISOString(),
      order,
    }
  }

  const updatedAt = new Date()
  const updateDoc: { $set: Record<string, unknown> } = { $set: { updatedAt } }

  if (nextStatus && !statusUnchanged) {
    updateDoc.$set.status = nextStatus
    if (nextStatus === 'confirmed') {
      updateDoc.$set.confirmedDate = new Date()
    } else if (nextStatus === 'shipped') {
      updateDoc.$set.shippedDate = new Date()
    } else if (nextStatus === 'delivered') {
      updateDoc.$set.deliveredDate = new Date()
    } else if (nextStatus === 'cancelled') {
      updateDoc.$set.cancelledAt = new Date()
      updateDoc.$set.requestedCancellation = false
      updateDoc.$set.cancellationRequestedAt = null
    }
  }

  if (nextPaymentStatus && !paymentUnchanged) {
    updateDoc.$set.paymentStatus = nextPaymentStatus
  }

  if (nextStatus && !statusUnchanged) {
    if (nextStatus === 'cancelled' && previousStatus !== 'cancelled') {
      await syncOrderItemsStock(siteId, order.items, 'increase')
      await adjustCouponUsesCount(siteId, order, -1)
    } else if (
      previousStatus === 'cancelled' &&
      STATUSES_THAT_RESERVE_STOCK.includes(nextStatus)
    ) {
      await syncOrderItemsStock(siteId, order.items, 'decrease')
      await adjustCouponUsesCount(siteId, order, 1)
    }
  }

  const result = await ordersCollection.updateOne(
    { _id: new ObjectId(orderId), siteId },
    updateDoc,
  )

  if (result.matchedCount === 0) {
    throw serviceError('Order not found or not authorized', 404)
  }

  const updatedOrder = await ordersCollection.findOne({ _id: new ObjectId(orderId), siteId })
  if (!updatedOrder) {
    throw serviceError('Order not found', 404)
  }

  const origin = String(order.origin || '').trim()
  const appliedStatus =
    nextStatus && !statusUnchanged ? nextStatus : null
  const appliedPayment =
    nextPaymentStatus && !paymentUnchanged ? nextPaymentStatus : null

  if (appliedStatus && origin) {
    try {
      await sendOrderStatusEmail(orderId, siteId, appliedStatus, origin)
    } catch (emailError) {
      console.error('Failed to send order status email:', emailError)
    }
  }

  if (appliedStatus && WHATSAPP_STATUS_EVENTS.has(appliedStatus as OrderWhatsAppEvent)) {
    void notifyOrderWhatsApp({
      siteId,
      orderId,
      event: appliedStatus as OrderWhatsAppEvent,
    })
  }

  // appliedPayment is only set when payment actually changed, so "already paid"
  // cannot reach here.
  if (appliedPayment === 'paid') {
    try {
      await sendDigitalDownloadEmail({ siteId, orderId })
    } catch (emailError) {
      console.error('Failed to send digital download email:', emailError)
    }
  }

  return {
    message: 'Status updated successfully',
    updatedAt: updatedAt.toISOString(),
    order: updatedOrder,
  }
}

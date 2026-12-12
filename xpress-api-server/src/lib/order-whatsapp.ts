import { ObjectId } from 'mongodb'
import { getDb } from '../db'
import { formatDateIndia } from './format-date-india'
import {
  isWhatsAppOrderNotifyEnabled,
  normalizeWhatsAppPhone,
  resolveWhatsAppCreds,
  sendWhatsAppTemplate,
  type WhatsAppTemplateComponent,
} from './whatsapp-cloud'

export type OrderWhatsAppEvent =
  | 'placed'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'cancel_requested'
  | 'cancel_rejected'

/**
 * Body params (must match Meta-approved definitions):
 * 1 companyName, 2 orderNumber, 3 orderDate, 4 statusLabel, 5 total
 * 6 courier, 7 trackingId — only for EVENTS_WITH_TRACKING
 *
 * Before deploy: add/approve {{6}} Courier + {{7}} Tracking ID on shipped/delivered
 * only. placed/confirmed/cancelled/cancel_requested/cancel_rejected stay at 5 vars.
 */
const DEFAULT_TEMPLATES: Record<OrderWhatsAppEvent, string> = {
  placed: 'order_placed_customer',
  confirmed: 'order_confirmed_customer',
  shipped: 'order_shipped_customer',
  delivered: 'order_delivered_customer',
  cancelled: 'order_cancelled_customer',
  cancel_requested: 'order_cancel_requested_customer',
  cancel_rejected: 'order_cancel_rejected_customer',
}

const EVENTS_WITH_TRACKING = new Set<OrderWhatsAppEvent>([
  'shipped',
  'delivered',
])

const STATUS_LABELS: Record<OrderWhatsAppEvent, string> = {
  placed: 'Placed',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  cancel_requested: 'Cancellation requested',
  cancel_rejected: 'Cancellation rejected',
}

function templateName(event: OrderWhatsAppEvent): string {
  return DEFAULT_TEMPLATES[event]
}

function formatMoney(value: unknown): string {
  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(amount)) return String(value ?? '')
  return amount.toFixed(2)
}

function bodyComponents(...values: string[]): WhatsAppTemplateComponent[] {
  return [
    {
      type: 'body',
      parameters: values.map((text) => ({ type: 'text' as const, text: text || '-' })),
    },
  ]
}

/** Never throws — safe to fire-and-forget from order routes. */
export async function notifyOrderWhatsApp(options: {
  siteId: string
  orderId: string
  event: OrderWhatsAppEvent
}): Promise<void> {
  const { siteId, orderId, event } = options

  try {
    if (!ObjectId.isValid(orderId)) return
    if (!(await isWhatsAppOrderNotifyEnabled(siteId))) return
    if (!resolveWhatsAppCreds()) return

    const db = getDb()
    const order = await db.collection('orders').findOne({ _id: new ObjectId(orderId), siteId })
    if (!order) return

    const customerPhone = normalizeWhatsAppPhone(order?.customerInfo?.phone)
    if (!customerPhone) return

    const site = await db.collection('sites').findOne({ _id: new ObjectId(siteId) })
    const companyName =
      String(site?.companyName || site?.meta?.businessName || 'Store').trim() || 'Store'

    const notifiedKey = `whatsappNotified.${event}`
    const claim = await db.collection('orders').updateOne(
      { _id: order._id, siteId, [notifiedKey]: { $exists: false } },
      { $set: { [notifiedKey]: new Date() } },
    )
    if (claim.modifiedCount !== 1) return

    try {
      const bodyValues = [
        companyName,
        String(order.orderNumber || orderId),
        formatDateIndia(order.orderDate ?? order.createdAt, '-'),
        STATUS_LABELS[event],
        formatMoney(order?.pricing?.total),
      ]
      if (EVENTS_WITH_TRACKING.has(event)) {
        bodyValues.push(
          String(order.shippingSettings?.courier || '').trim(),
          String(order.shippingSettings?.trackingId || '').trim(),
        )
      }

      await sendWhatsAppTemplate({
        siteId,
        to: customerPhone,
        templateName: templateName(event),
        components: bodyComponents(...bodyValues),
      })
    } catch (sendError) {
      await db.collection('orders').updateOne(
        { _id: order._id, siteId },
        { $unset: { [notifiedKey]: '' } },
      )
      throw sendError
    }
  } catch (error) {
    console.error('[whatsapp] order notify failed', {
      siteId,
      orderId,
      event,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}

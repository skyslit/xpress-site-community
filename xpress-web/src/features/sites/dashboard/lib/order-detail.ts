import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { countryNameFromCode } from '@/features/sites/data/countries'
import type { Site } from '@/features/sites/api/sites.api'
import { getPlatformStoreUrl } from '@/features/sites/lib/site-url'
import { getBaseDomain } from '@/lib/get-base-domain'
import { env } from '@/config/env'

export const ORDER_STATUS_OPTIONS = [
  { value: 'placed', label: 'Unconfirmed' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'delivered', label: 'Delivered' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'refunded', label: 'Refunded' },
] as const

export const PAYMENT_STATUS_OPTIONS = [
  { value: 'pending', label: 'Unpaid' },
  { value: 'partially_paid', label: 'Partially paid' },
  { value: 'paid', label: 'Paid' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'partially_refunded', label: 'Partially refunded' },
] as const

export const CANCELLATION_REJECTION_REASONS = [
  { id: 'already_processing', label: 'Order is already being prepared' },
  { id: 'already_shipped', label: 'Order has already been shipped' },
  { id: 'custom_item', label: 'Custom or personalised item cannot be cancelled' },
  { id: 'outside_window', label: 'Cancellation window has passed' },
  { id: 'other', label: 'Other' },
] as const

export function hasCancellationRequested(order: {
  requestedCancellation?: boolean
  status: string
}): boolean {
  return order.requestedCancellation === true && order.status !== 'cancelled'
}

export function formatOrderAddress(order: StoreOrder): string {
  const addr = order.deliveryAddress
  if (!addr) return '—'
  const parts = [
    addr.address,
    addr.city,
    addr.state,
    addr.pinCode,
    countryNameFromCode(addr.country),
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : '—'
}

export function getItemLineTotal(item: {
  finalPriceAfterTax?: number | null
  price?: number
}): number {
  return item.finalPriceAfterTax ?? item.price ?? 0
}

export function getItemVariantLabel(extras: Record<string, unknown> | null | undefined): string | null {
  if (!extras) return null
  const title = extras.optionTitle
  if (title != null && String(title).trim()) return String(title)
  const entries = Object.entries(extras).filter(
    ([key]) => key !== 'optionSlug' && key !== 'customisation',
  )
  if (entries.length === 0) return null
  return entries.map(([k, v]) => `${k}: ${v}`).join(' · ')
}

export function getOrderItemOfferLabel(
  order: StoreOrder,
  item: NonNullable<StoreOrder['items']>[number],
): string {
  const row = (order.offersApplied ?? []).find(
    (entry) => entry?.id && entry.id === item.appliedOfferId,
  )
  const name = String(row?.name || item.offerLabel || '').trim()
  if (!name) return ''
  const kind = row?.type === 'combo' ? '(Combo) ' : ''
  return `Offer applied: ${kind}${name}`
}

export const SHIPPING_LABEL_PAPER_SIZES = ['A4', 'A5', 'A6', 'Letter'] as const
export type ShippingLabelPaperSize = (typeof SHIPPING_LABEL_PAPER_SIZES)[number]

export function buildOrderDocumentPdfUrl(
  order: StoreOrder,
  site: Site,
  docSlug: 'invoice' | 'shipping-label',
  paperSize: ShippingLabelPaperSize = 'A4',
): string | null {
  const origin = getPlatformStoreUrl(site)
  if (!origin || !order.siteId) return null

  const updatedAtNum = order.updatedAt ? new Date(order.updatedAt).getTime() : 0
  const pageUrl = `${origin}/${docSlug}?siteId=${encodeURIComponent(order.siteId)}&orderId=${encodeURIComponent(order._id)}&updatedAt=${updatedAtNum}`

  const pdfBase = env.VITE_PDF_URL || `https://pdf.${getBaseDomain()}`
  const pdfApiUrl = new URL(`${pdfBase}/api/v1/pdf`)
  pdfApiUrl.searchParams.set('paperSize', paperSize)
  pdfApiUrl.searchParams.set('url', pageUrl)
  if (docSlug === 'shipping-label') {
    pdfApiUrl.searchParams.set('force', 'true')
  }
  return pdfApiUrl.toString()
}

export function isShiprocketShipment(order: StoreOrder): boolean {
  return Boolean(order.shipmentProvider)
}

export function isDigitalOnlyOrder(order: StoreOrder): boolean {
  const items = order.items ?? []
  return items.length > 0 && items.every((item) => item.isDigital === true)
}

export function formatShiprocketPackagingSummary(order: StoreOrder): string {
  const boxName = order.shippingBoxName?.trim()
  const length = Number(order.shippingLength)
  const breadth = Number(order.shippingBreadth)
  const height = Number(order.shippingHeight)
  const hasDimensions = [length, breadth, height].every(
    (value) => Number.isFinite(value) && value > 0,
  )

  if (!hasDimensions) {
    return boxName ? `your ${boxName} box` : 'the selected box dimensions'
  }

  const dimensions = `${length} × ${breadth} × ${height} cm`
  const weight = Number(order.shippingWeight)
  const sizeSummary =
    Number.isFinite(weight) && weight > 0 ? `${dimensions}, up to ${weight} kg` : dimensions

  if (boxName) return `${boxName} (${sizeSummary})`
  return sizeSummary
}

export function getOrderPaymentFee(order: StoreOrder): number {
  const fee = Number(order.pricing?.paymentFee ?? 0)
  return Number.isFinite(fee) && fee > 0 ? fee : 0
}

/** Non-digital, non-Shiprocket orders — matches Expo print-label visibility. */
export function canDownloadShippingLabel(order: StoreOrder): boolean {
  return !isShiprocketShipment(order) && !isDigitalOnlyOrder(order)
}

export type OrderCoupon = {
  code: string
  discountType?: string
  discountAmount?: number
}

export function getOrderCoupons(order: StoreOrder): OrderCoupon[] {
  return (order.coupons ?? [])
    .filter((coupon) => String(coupon.code ?? '').trim())
    .map((coupon) => ({
      code: String(coupon.code).trim(),
      discountType: coupon.discountType,
      discountAmount: coupon.discountAmount,
    }))
}

export function formatOrderCouponDetail(coupon: OrderCoupon, currencySymbol: string): string {
  const amount = Number(coupon.discountAmount)
  if (!Number.isFinite(amount)) return ''
  if (coupon.discountType === 'percentage') return `${amount}% off`
  if (coupon.discountType === 'fixed') return `${currencySymbol}${amount.toFixed(2)} off`
  return ''
}

export function formatPrepaymentMethodLabel(
  prepaymentMethod: { type?: string | null; name?: string | null } | null | undefined,
): string | null {
  const name = prepaymentMethod?.name?.trim()
  if (name) return name
  const type = prepaymentMethod?.type?.trim()
  return type || null
}

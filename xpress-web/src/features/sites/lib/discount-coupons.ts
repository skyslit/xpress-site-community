import { formatUtcDate } from '@/lib/date'

export type DiscountType = 'fixed' | 'percentage'
export type UsageType = 'single' | 'multiple' | 'until_expiry'
export type ProductScope = 'all' | 'categories' | 'custom'
export type CouponPaymentMethodId = 'cod' | 'razorpay' | 'upi'
export type CouponListFilter = 'all' | 'active' | 'expired'
export type CouponListStatus = 'active' | 'expired' | 'archived'

export type CouponPickerItem = {
  _id: string
  title: string
  /** Category banner or product thumbnail asset id. */
  imageId?: string | null
}

export type StoreCouponOrderStats = {
  orderCount: number
  totalSales: number
  totalDiscount: number
}

/** Merchant coupon document used by the web UI. */
export type StoreCoupon = {
  _id: string
  code: string
  discountType: DiscountType
  applyOnTotal: boolean
  discountAmount: number
  hasExpiry: boolean
  expiresAt: string | null
  active: boolean
  usesCount: number
  maxUses: number | null
  usageType: UsageType
  hasMinOrder: boolean
  minOrderValue: number | null
  productScope: ProductScope
  categoryIds: string[]
  productIds: string[]
  limitPaymentMethods: boolean
  allowedPaymentMethodIds: CouponPaymentMethodId[]
  createdAt?: string
  updatedAt?: string
}

export type CreateCouponPayload = {
  code: string
  discountType: DiscountType
  applyOnTotal: boolean
  discountAmount: number
  hasMinOrder: boolean
  minOrderValue: number | null
  hasExpiry: boolean
  expiresAt: string | null
  usageType: UsageType
  maxUses: number | null
  productScope: ProductScope
  categoryIds: string[]
  productIds: string[]
  limitPaymentMethods: boolean
  allowedPaymentMethodIds: CouponPaymentMethodId[]
}

export const COUPON_CODE_MAX = 20

export const COUPON_LIST_FILTERS: { key: CouponListFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'expired', label: 'Expired' },
]

export function isCouponListFilter(value: string): value is CouponListFilter {
  return COUPON_LIST_FILTERS.some((f) => f.key === value)
}

export function getCouponListStatus(c: StoreCoupon): CouponListStatus {
  if (!c.active) return 'archived'
  if (c.hasExpiry) {
    if (!c.expiresAt) return 'expired'
    const exp = new Date(c.expiresAt)
    if (Date.now() > exp.getTime()) return 'expired'
  }
  if (c.usageType === 'single' && c.usesCount >= 1) return 'expired'
  if (c.usageType === 'multiple' && c.maxUses != null && c.usesCount >= c.maxUses) {
    return 'expired'
  }
  return 'active'
}

export function listStatusSortRank(status: CouponListStatus): number {
  if (status === 'active') return 0
  if (status === 'expired') return 1
  return 2
}

export function couponStatusLabel(status: CouponListStatus): string {
  if (status === 'expired') return 'Expired'
  if (status === 'archived') return 'Archived'
  return 'Active'
}

export function formatDiscountHeadline(c: StoreCoupon, currencySymbol: string): string {
  const amt = c.discountAmount
  if (c.discountType === 'percentage') return `GET ${amt}% OFF`
  const s = Number.isInteger(amt) ? String(amt) : amt.toFixed(2)
  return `GET ${currencySymbol}${s} OFF`
}

export function formatExpiryLabel(c: StoreCoupon): string | null {
  if (!c.hasExpiry || !c.expiresAt) return null
  return formatUtcDate(c.expiresAt)
}

function allowedPaymentMethodTermLabel(id: CouponPaymentMethodId): string {
  if (id === 'razorpay') return 'online payments'
  if (id === 'upi') return 'UPI'
  return 'COD'
}

function formatAllowedPaymentMethodsLine(ids: CouponPaymentMethodId[]): string | null {
  if (ids.length === 0) return null
  const labels = ids.map(allowedPaymentMethodTermLabel)
  if (labels.length === 1) return `Only applicable on ${labels[0]}`
  if (labels.length === 2) return `Only applicable on ${labels[0]} and ${labels[1]}`
  return `Only applicable on ${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

export function buildTermsLines(c: StoreCoupon, currencySymbol: string): string[] {
  const lines: string[] = []

  if (c.hasMinOrder && c.minOrderValue != null && c.minOrderValue > 0) {
    const v = Number.isInteger(c.minOrderValue)
      ? String(c.minOrderValue)
      : c.minOrderValue.toFixed(2)
    lines.push(`Redeemable on orders above ${currencySymbol}${v}`)
  } else {
    lines.push('Redeemable on all order values and price ranges.')
  }

  if (c.productScope === 'categories') {
    lines.push(
      'Applies only to selected categories. Can be used to purchase only items eligible for coupon usage',
    )
  } else if (c.productScope === 'custom') {
    lines.push(
      'Applies only to selected products. Can be used to purchase only items eligible for coupon usage',
    )
  } else {
    lines.push('Can be used to purchase all products.')
  }

  if (c.limitPaymentMethods) {
    const paymentLine = formatAllowedPaymentMethodsLine(c.allowedPaymentMethodIds)
    if (paymentLine) lines.push(paymentLine)
  }

  if (c.discountType === 'fixed') {
    lines.push(
      c.applyOnTotal
        ? 'Fixed discount applies once to eligible order subtotal.'
        : 'Fixed discount applies per eligible product line (capped by each line).',
    )
  }

  const expiryLabel = formatExpiryLabel(c)
  if (expiryLabel) lines.push(`Expires at the end of ${expiryLabel}`)

  return lines
}

export function usageFraction(c: StoreCoupon): { used: number; cap: number | null } {
  if (c.usageType === 'single') return { used: Math.min(c.usesCount, 1), cap: 1 }
  if (c.usageType === 'multiple' && c.maxUses != null) {
    return { used: c.usesCount, cap: c.maxUses }
  }
  return { used: c.usesCount, cap: null }
}

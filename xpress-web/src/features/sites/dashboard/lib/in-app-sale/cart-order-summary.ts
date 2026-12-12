import type { InAppSaleCart } from '@/features/sites/api/in-app-sale.types'
import { formatCurrency } from '../store-dashboard.utils'
import { hasCustomerAddress } from './cart-helpers'

export type OrderSummaryRow = {
  key: string
  label: string
  value: string
  variant?: 'default' | 'discount' | 'total' | 'freeShipping'
}

export type CartOrderSummary = {
  rows: OrderSummaryRow[]
  paymentSplit?: {
    amountDueNow: number
    payOnDeliveryAmount: number
  }
}

export function getCartPaymentFee(cart: InAppSaleCart): number {
  const fee = Number(cart.paymentFee ?? 0)
  return Number.isFinite(fee) && fee > 0 ? fee : 0
}

export function getCartDiscount(cart: InAppSaleCart): number {
  const discount = Number(cart.discount ?? 0)
  return Number.isFinite(discount) && discount > 0.001 ? discount : 0
}

export function getCartOrderSummary(cart: InAppSaleCart, currencySymbol: string): CartOrderSummary {
  const rows: OrderSummaryRow[] = []

  rows.push({
    key: 'subtotal',
    label: 'Subtotal',
    value: `${currencySymbol}${formatCurrency(cart.subtotal ?? 0)}`,
  })

  if (hasCustomerAddress(cart.customerAddress)) {
    const shipping = Number(cart.deliveryFee ?? 0)
    if (shipping === 0) {
      rows.push({ key: 'shipping', label: 'Shipping', value: 'FREE', variant: 'freeShipping' })
    } else {
      rows.push({
        key: 'shipping',
        label: 'Shipping',
        value: `${currencySymbol}${formatCurrency(shipping)}`,
      })
    }
  }

  const handlingFee = Number(cart.handlingFee ?? 0)
  if (handlingFee > 0) {
    rows.push({
      key: 'handlingFee',
      label: 'Handling Fee',
      value: `${currencySymbol}${formatCurrency(handlingFee)}`,
    })
  }

  rows.push({
    key: 'tax',
    label: 'Tax',
    value: `${currencySymbol}${formatCurrency(cart.totalTax ?? 0)}`,
  })

  const paymentFee = getCartPaymentFee(cart)
  if (cart.paymentFeeDisabled === true) {
    rows.push({
      key: 'paymentFee',
      label: 'Payment Method Fee',
      value: 'Waived',
      variant: 'freeShipping',
    })
  } else if (paymentFee > 0) {
    rows.push({
      key: 'paymentFee',
      label: 'Payment Method Fee',
      value: `${currencySymbol}${formatCurrency(paymentFee)}`,
    })
  }

  const discount = getCartDiscount(cart)
  if (discount > 0) {
    rows.push({
      key: 'discount',
      label: 'Discount',
      value: `−${currencySymbol}${formatCurrency(discount)}`,
      variant: 'discount',
    })
  }

  rows.push({
    key: 'total',
    label: 'Total',
    value: `${currencySymbol}${formatCurrency(cart.totalWithTax ?? 0)}`,
    variant: 'total',
  })

  const amountDueNow = Number(cart.amountDueNow ?? 0)
  const payOnDeliveryAmount = Number(cart.payOnDeliveryAmount ?? 0)
  const showPaymentSplit = amountDueNow > 0 && payOnDeliveryAmount > 0

  return {
    rows,
    paymentSplit: showPaymentSplit ? { amountDueNow, payOnDeliveryAmount } : undefined,
  }
}

export function normalizeCouponCode(raw: string): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
}

export function formatCouponDetail(
  coupon: {
    discountType?: string | null
    discountAmount?: number | null
  },
  currencySymbol: string,
): string {
  const amount = Number(coupon.discountAmount)
  if (!Number.isFinite(amount)) return ''
  if (coupon.discountType === 'percentage') return `${amount}% off`
  if (coupon.discountType === 'fixed') return `${currencySymbol}${amount.toFixed(2)} off`
  return ''
}

export function getPrimaryAppliedCoupon(cart: InAppSaleCart | null | undefined) {
  if (!cart?.coupons?.length) return null
  return cart.coupons[cart.coupons.length - 1]
}

export function formatAppliedCouponMessage(
  coupons: Array<{ code?: string }>,
): string {
  const codes = coupons.map((c) => String(c?.code ?? '').trim()).filter(Boolean)
  if (codes.length === 1) return `${codes[0]} is applied`
  if (codes.length > 1) return `${codes.join(', ')} applied`
  return 'Coupon applied'
}

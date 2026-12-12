import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const couponIdParamSchema = z.object({
  couponId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid coupon id'),
})

const discountTypeSchema = z.enum(['fixed', 'percentage'])
const usageTypeSchema = z.enum(['single', 'multiple', 'until_expiry'])
const productScopeSchema = z.enum(['all', 'categories', 'custom'])
const paymentMethodIdSchema = z.enum(['cod', 'razorpay', 'upi'])

export const couponInputSchema = z.object({
  code: z.string().min(1),
  discountType: discountTypeSchema,
  applyOnTotal: z.boolean(),
  discountAmount: z.number(),
  hasMinOrder: z.boolean(),
  minOrderValue: z.number().nullable(),
  hasExpiry: z.boolean(),
  expiresAt: z.string().nullable(),
  usageType: usageTypeSchema,
  maxUses: z.number().nullable(),
  productScope: productScopeSchema,
  categoryIds: z.array(z.string()),
  productIds: z.array(z.string()),
  limitPaymentMethods: z.boolean(),
  allowedPaymentMethodIds: z.array(paymentMethodIdSchema),
})

export type CouponInput = z.infer<typeof couponInputSchema>
type PaymentMethodId = z.infer<typeof paymentMethodIdSchema>

export type NormalizedCouponFields = {
  code: string
  discountType: 'fixed' | 'percentage'
  applyOnTotal: boolean
  discountAmount: number
  hasMinOrder: boolean
  minOrderValue: number | null
  hasExpiry: boolean
  expiresAt: Date | null
  usageType: 'single' | 'multiple' | 'until_expiry'
  maxUses: number | null
  productScope: 'all' | 'categories' | 'custom'
  categoryIds: string[]
  productIds: string[]
  limitPaymentMethods: boolean
  allowedPaymentMethodIds: PaymentMethodId[]
}

export type ServiceError = Error & { status: number }

export function serviceError(message: string, status: number): ServiceError {
  const err = new Error(message) as ServiceError
  err.status = status
  return err
}

export function normalizeCouponPayload(raw: CouponInput): NormalizedCouponFields {
  const code = raw.code
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
  if (!code || code.length > 20) {
    throw serviceError('Invalid coupon code', 400)
  }

  const discountType = raw.discountType
  const applyOnTotal = discountType === 'percentage' ? true : raw.applyOnTotal
  const discountAmount = raw.discountAmount

  if (!Number.isFinite(discountAmount) || discountAmount <= 0) {
    throw serviceError('Invalid discount amount', 400)
  }
  if (discountType === 'percentage' && discountAmount > 100) {
    throw serviceError('Percentage must be ≤ 100', 400)
  }

  const hasExpiry = raw.hasExpiry
  let expiresAt: Date | null = null
  if (hasExpiry) {
    if (!raw.expiresAt) {
      throw serviceError('Expiry date is required when expiry is enabled', 400)
    }
    const d = new Date(raw.expiresAt)
    if (Number.isNaN(d.getTime())) {
      throw serviceError('Invalid expiry date', 400)
    }
    expiresAt = d
  }

  const usageType = raw.usageType
  let maxUses: number | null = null
  if (usageType === 'single') {
    maxUses = 1
  } else if (usageType === 'multiple') {
    maxUses = raw.maxUses
    if (maxUses == null || !Number.isInteger(maxUses) || maxUses < 1) {
      throw serviceError('Invalid max uses', 400)
    }
  }

  const hasMinOrder = raw.hasMinOrder
  const minOrderValue = hasMinOrder ? raw.minOrderValue : null
  if (hasMinOrder && (minOrderValue == null || !Number.isFinite(minOrderValue) || minOrderValue < 0)) {
    throw serviceError('Invalid minimum order value', 400)
  }

  const productScope = raw.productScope
  const categoryIds =
    productScope === 'categories' ? [...new Set(raw.categoryIds.filter(Boolean))] : []
  const productIds = productScope === 'custom' ? raw.productIds.filter(Boolean) : []

  if (productScope === 'categories' && categoryIds.length === 0) {
    throw serviceError('Select at least one category', 400)
  }

  const limitPaymentMethods = raw.limitPaymentMethods
  const allowedPaymentMethodIds = limitPaymentMethods
    ? [...new Set(raw.allowedPaymentMethodIds)]
    : []

  if (limitPaymentMethods && allowedPaymentMethodIds.length === 0) {
    throw serviceError('Select at least one payment method', 400)
  }

  return {
    code,
    discountType,
    applyOnTotal,
    discountAmount,
    hasMinOrder,
    minOrderValue,
    hasExpiry,
    expiresAt,
    usageType,
    maxUses,
    productScope,
    categoryIds,
    productIds,
    limitPaymentMethods,
    allowedPaymentMethodIds,
  }
}

export function parseCouponBody(body: unknown): CouponInput {
  if (!body || typeof body !== 'object' || !('coupon' in body)) {
    throw serviceError('Expected { coupon: { ... } }', 400)
  }
  const parsed = couponInputSchema.safeParse((body as { coupon: unknown }).coupon)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid coupon payload', 400)
  }
  return parsed.data
}

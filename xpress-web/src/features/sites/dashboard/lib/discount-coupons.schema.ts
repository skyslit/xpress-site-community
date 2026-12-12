import { z } from 'zod'
import { endOfUtcDayIso, toDateInputValue } from '@/lib/date'
import { COUPON_CODE_MAX, type CreateCouponPayload, type StoreCoupon } from '@/features/sites/lib/discount-coupons'

const positiveNumberString = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}`)
    .refine((v) => Number(v) > 0, `Enter a valid ${label}`)

export const couponFormSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, 'Enter a coupon code')
      .max(COUPON_CODE_MAX, `Max ${COUPON_CODE_MAX} characters`)
      .regex(/^[A-Z0-9]+$/, 'Use letters and numbers only'),
    discountType: z.enum(['fixed', 'percentage']),
    discountAmount: positiveNumberString('discount amount'),
    applyOnTotal: z.boolean(),
    hasMinOrder: z.boolean(),
    minOrderValue: z.string(),
    hasExpiry: z.boolean(),
    expiryDate: z.string(),
    usageType: z.enum(['single', 'multiple', 'until_expiry']),
    maxUses: z.string(),
    productScope: z.enum(['all', 'categories', 'custom']),
    categoryIds: z.array(z.string()),
    productIds: z.array(z.string()),
    limitPaymentMethods: z.boolean(),
    allowedPaymentMethodIds: z.array(z.enum(['cod', 'razorpay', 'upi'])),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === 'percentage' && Number(data.discountAmount) > 100) {
      ctx.addIssue({
        code: 'custom',
        path: ['discountAmount'],
        message: 'Percentage cannot exceed 100',
      })
    }

    if (data.hasMinOrder && !(Number(data.minOrderValue) > 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['minOrderValue'],
        message: 'Enter a valid minimum order value',
      })
    }

    if (data.hasExpiry && !data.expiryDate) {
      ctx.addIssue({
        code: 'custom',
        path: ['expiryDate'],
        message: 'Pick an expiry date',
      })
    }

    if (data.usageType === 'until_expiry' && !data.hasExpiry) {
      ctx.addIssue({
        code: 'custom',
        path: ['hasExpiry'],
        message: 'Until expiry requires an expiry date',
      })
    }

    if (data.usageType === 'multiple' && !(Number(data.maxUses) >= 1)) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxUses'],
        message: 'Enter how many times this coupon can be used',
      })
    }

    if (data.productScope === 'categories' && data.categoryIds.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['categoryIds'],
        message: 'Select at least one category',
      })
    }

    if (data.productScope === 'custom' && data.productIds.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['productIds'],
        message: 'Select at least one product',
      })
    }

    if (data.limitPaymentMethods && data.allowedPaymentMethodIds.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['allowedPaymentMethodIds'],
        message: 'Select at least one payment method',
      })
    }
  })

export type CouponFormValues = z.infer<typeof couponFormSchema>

export const DEFAULT_COUPON_FORM_VALUES: CouponFormValues = {
  code: '',
  discountType: 'percentage',
  discountAmount: '',
  applyOnTotal: true,
  hasMinOrder: false,
  minOrderValue: '',
  hasExpiry: false,
  expiryDate: '',
  usageType: 'multiple',
  maxUses: '100',
  productScope: 'all',
  categoryIds: [],
  productIds: [],
  limitPaymentMethods: false,
  allowedPaymentMethodIds: [],
}

export function storeCouponToFormValues(coupon: StoreCoupon): CouponFormValues {
  return {
    code: coupon.code,
    discountType: coupon.discountType,
    discountAmount: String(coupon.discountAmount),
    applyOnTotal: coupon.applyOnTotal,
    hasMinOrder: coupon.hasMinOrder,
    minOrderValue: coupon.minOrderValue != null ? String(coupon.minOrderValue) : '',
    hasExpiry: coupon.hasExpiry,
    expiryDate: toDateInputValue(coupon.expiresAt),
    usageType: coupon.usageType,
    maxUses:
      coupon.maxUses != null
        ? String(coupon.maxUses)
        : coupon.usageType === 'multiple'
          ? '100'
          : '',
    productScope: coupon.productScope,
    categoryIds: [...coupon.categoryIds],
    productIds: [...coupon.productIds],
    limitPaymentMethods: coupon.limitPaymentMethods,
    allowedPaymentMethodIds: [...coupon.allowedPaymentMethodIds],
  }
}

export function formValuesToCreatePayload(values: CouponFormValues): CreateCouponPayload {
  let maxUses: number | null = null
  if (values.usageType === 'multiple') maxUses = Math.floor(Number(values.maxUses))
  else if (values.usageType === 'single') maxUses = 1

  return {
    code: values.code,
    discountType: values.discountType,
    applyOnTotal: values.discountType === 'percentage' ? true : values.applyOnTotal,
    discountAmount: Number(values.discountAmount),
    hasMinOrder: values.hasMinOrder,
    minOrderValue: values.hasMinOrder ? Number(values.minOrderValue) : null,
    hasExpiry: values.hasExpiry,
    expiresAt: values.hasExpiry ? endOfUtcDayIso(values.expiryDate) : null,
    usageType: values.usageType,
    maxUses,
    productScope: values.productScope,
    categoryIds: values.productScope === 'categories' ? values.categoryIds : [],
    productIds: values.productScope === 'custom' ? values.productIds : [],
    limitPaymentMethods: values.limitPaymentMethods,
    allowedPaymentMethodIds: values.limitPaymentMethods
      ? values.allowedPaymentMethodIds
      : [],
  }
}

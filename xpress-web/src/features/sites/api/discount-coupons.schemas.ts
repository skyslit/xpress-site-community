import { z } from 'zod'
import type { StoreCoupon } from '@/features/sites/lib/discount-coupons'

const discountTypeSchema = z.enum(['fixed', 'percentage'])
const usageTypeSchema = z.enum(['single', 'multiple', 'until_expiry'])
const productScopeSchema = z.enum(['all', 'categories', 'custom'])
const paymentMethodIdSchema = z.enum(['cod', 'razorpay', 'upi'])

export const storeCouponSchema: z.ZodType<StoreCoupon> = z.object({
  _id: z.string(),
  code: z.string(),
  discountType: discountTypeSchema,
  applyOnTotal: z.boolean(),
  discountAmount: z.number(),
  hasExpiry: z.boolean(),
  expiresAt: z.string().nullable(),
  active: z.boolean(),
  usesCount: z.number(),
  maxUses: z.number().nullable(),
  usageType: usageTypeSchema,
  hasMinOrder: z.boolean(),
  minOrderValue: z.number().nullable(),
  productScope: productScopeSchema,
  categoryIds: z.array(z.string()),
  productIds: z.array(z.string()),
  limitPaymentMethods: z.boolean().default(false),
  allowedPaymentMethodIds: z.array(paymentMethodIdSchema).default([]),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export const couponsListResponseSchema = z.object({
  coupons: z.array(storeCouponSchema),
})

export const couponResponseSchema = z.object({
  coupon: storeCouponSchema,
})

export const couponMutationResponseSchema = z.object({
  success: z.boolean(),
  coupon: storeCouponSchema,
})

export const couponStatsResponseSchema = z.object({
  stats: z.object({
    orderCount: z.number(),
    totalSales: z.number(),
    totalDiscount: z.number(),
  }),
})

export const couponCategorySchema = z
  .object({
    _id: z.string(),
    title: z.string(),
    bannerImage: z.string().nullish(),
  })
  .transform((c) => ({
    _id: c._id,
    title: c.title,
    imageId: c.bannerImage ?? null,
  }))

export const couponProductSchema = z
  .object({
    _id: z.string(),
    name: z.string(),
    images: z.array(z.string()).optional().default([]),
  })
  .transform((p) => ({
    _id: p._id,
    title: p.name,
    imageId: p.images[0] ?? null,
  }))

export const couponCategoriesResponseSchema = z.object({
  categories: z.array(couponCategorySchema),
})

export const couponProductsResponseSchema = z.object({
  products: z.array(couponProductSchema),
})

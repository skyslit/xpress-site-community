import { client } from '@/lib/http/client'
import type { CreateCouponPayload } from '@/features/sites/lib/discount-coupons'
import {
  couponCategoriesResponseSchema,
  couponMutationResponseSchema,
  couponProductsResponseSchema,
  couponResponseSchema,
  couponStatsResponseSchema,
  couponsListResponseSchema,
} from './discount-coupons.schemas'

export const fetchCoupons = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/store/coupons', {
    params: { siteId },
  })
  return couponsListResponseSchema.parse(data).coupons
}

export const fetchCoupon = async (siteId: string, couponId: string) => {
  const { data } = await client.get(`/sites/v1/store/coupons/${couponId}`, {
    params: { siteId },
  })
  return couponResponseSchema.parse(data).coupon
}

export const fetchCouponStats = async (siteId: string, couponId: string) => {
  const { data } = await client.get(`/sites/v1/store/coupons/${couponId}/stats`, {
    params: { siteId },
  })
  return couponStatsResponseSchema.parse(data).stats
}

export const createCoupon = async (siteId: string, coupon: CreateCouponPayload) => {
  const { data } = await client.post(
    '/sites/v1/store/coupons',
    { coupon },
    { params: { siteId } },
  )
  return couponMutationResponseSchema.parse(data).coupon
}

export const updateCoupon = async (
  siteId: string,
  couponId: string,
  coupon: CreateCouponPayload,
) => {
  const { data } = await client.patch(
    `/sites/v1/store/coupons/${couponId}`,
    { coupon },
    { params: { siteId } },
  )
  return couponMutationResponseSchema.parse(data).coupon
}

export const deleteCoupon = async (siteId: string, couponId: string) => {
  await client.delete(`/sites/v1/store/coupons/${couponId}`, {
    params: { siteId },
  })
}

export const fetchCouponCategories = async (
  siteId: string,
  options?: { page?: number; limit?: number },
) => {
  const { data } = await client.get('/sites/v1/store/categories', {
    params: {
      siteId,
      page: options?.page ?? 1,
      limit: options?.limit ?? 100,
    },
  })
  return couponCategoriesResponseSchema.parse(data).categories
}

export const fetchCouponProducts = async (
  siteId: string,
  options?: { page?: number; limit?: number },
) => {
  const { data } = await client.get('/sites/v1/store/products', {
    params: {
      siteId,
      page: options?.page ?? 1,
      limit: options?.limit ?? 100,
    },
  })
  return couponProductsResponseSchema.parse(data).products
}

export const fetchCouponProductsByIds = async (siteId: string, productIds: string[]) => {
  if (productIds.length === 0) return []
  const { data } = await client.post(
    '/sites/v1/store/products/by-ids',
    { productIds },
    { params: { siteId } },
  )
  return couponProductsResponseSchema.parse(data).products
}

import { client } from '@/lib/http/client'
import {
  productReviewResponseSchema,
  productReviewsListResponseSchema,
  type CreateProductReviewPayload,
  type ProductReview,
  type UpdateProductReviewPayload,
  type reviewStatusTabSchema,
} from './product-reviews.schemas'
import type { z } from 'zod'

export type ReviewStatusTab = z.infer<typeof reviewStatusTabSchema>

export type ListProductReviewsParams = {
  page: number
  limit?: number
  statusTab?: ReviewStatusTab
  rating?: number
  withImages?: boolean
  includeCounts?: boolean
}

export const fetchProductReviews = async (
  siteId: string,
  productId: string,
  params: ListProductReviewsParams,
) => {
  const { data } = await client.get(`/sites/v1/store/manage/products/${productId}/reviews`, {
    params: {
      siteId,
      page: params.page,
      limit: params.limit ?? 10,
      statusTab: params.statusTab,
      rating: params.rating,
      withImages: params.withImages ? 'true' : undefined,
      includeCounts: params.includeCounts ? 'true' : undefined,
    },
  })
  return productReviewsListResponseSchema.parse(data)
}

export const createProductReview = async (
  siteId: string,
  productId: string,
  payload: CreateProductReviewPayload,
) => {
  const { data } = await client.post(
    `/sites/v1/store/manage/products/${productId}/reviews`,
    payload,
    { params: { siteId } },
  )
  return productReviewResponseSchema.parse(data).review
}

export const updateProductReview = async (
  siteId: string,
  productId: string,
  reviewId: string,
  payload: UpdateProductReviewPayload,
) => {
  const { data } = await client.patch(
    `/sites/v1/store/manage/products/${productId}/reviews/${reviewId}`,
    payload,
    { params: { siteId } },
  )
  return productReviewResponseSchema.parse(data).review
}

export const updateProductReviewStatus = async (
  siteId: string,
  productId: string,
  reviewId: string,
  status: 'public' | 'private',
) => {
  const { data } = await client.patch(
    `/sites/v1/store/manage/products/${productId}/reviews/${reviewId}/status`,
    { status },
    { params: { siteId } },
  )
  return productReviewResponseSchema.parse(data).review
}

export const deleteProductReview = async (
  siteId: string,
  productId: string,
  reviewId: string,
) => {
  await client.delete(`/sites/v1/store/manage/products/${productId}/reviews/${reviewId}`, {
    params: { siteId },
  })
}

export const uploadProductReviewPhoto = async (
  siteId: string,
  productId: string,
  reviewId: string,
  file: File,
): Promise<ProductReview> => {
  const formData = new FormData()
  formData.append('image', file)
  const { data } = await client.put(
    `/sites/v1/store/manage/products/${productId}/reviews/${reviewId}/photos`,
    formData,
    {
      params: { siteId },
      headers: { 'Content-Type': 'multipart/form-data' },
    },
  )
  return productReviewResponseSchema.parse(data).review
}

export const deleteProductReviewPhoto = async (
  siteId: string,
  productId: string,
  reviewId: string,
  photoPath: string,
) => {
  const { data } = await client.delete(
    `/sites/v1/store/manage/products/${productId}/reviews/${reviewId}/photos`,
    {
      params: { siteId },
      data: { photoPath },
    },
  )
  return productReviewResponseSchema.parse(data).review
}

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchPendingProductReviews } from '@/features/sites/api/product-reviews-pending.api'
import {
  createProductReview,
  deleteProductReview,
  deleteProductReviewPhoto,
  fetchProductReviews,
  updateProductReview,
  updateProductReviewStatus,
  uploadProductReviewPhoto,
  type ListProductReviewsParams,
} from '@/features/sites/api/product-reviews.api'
import type {
  CreateProductReviewPayload,
  UpdateProductReviewPayload,
} from '@/features/sites/api/product-reviews.schemas'
import { queryKeys } from '@/lib/query/keys'

export const usePendingProductReviews = (siteId: string | undefined, page: number) =>
  useQuery({
    queryKey: queryKeys.productReviews.pendingList(siteId ?? '', page),
    queryFn: () => fetchPendingProductReviews(siteId!, { page }),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
  })

export const useProductReviews = (
  siteId: string | undefined,
  productId: string | undefined,
  params: ListProductReviewsParams,
) =>
  useQuery({
    queryKey: queryKeys.productReviews.list(siteId ?? '', productId ?? '', params),
    queryFn: () => fetchProductReviews(siteId!, productId!, params),
    enabled: Boolean(siteId && productId),
  })

export const useCreateProductReview = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreateProductReviewPayload) =>
      createProductReview(siteId, productId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.all(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.detailAll(siteId, productId) })
    },
  })
}

export const useUpdateProductReview = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      reviewId,
      payload,
    }: {
      reviewId: string
      payload: UpdateProductReviewPayload
    }) => updateProductReview(siteId, productId, reviewId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.all(siteId, productId) })
    },
  })
}

export const useUpdateProductReviewStatus = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({
      reviewId,
      status,
    }: {
      reviewId: string
      status: 'public' | 'private'
    }) => updateProductReviewStatus(siteId, productId, reviewId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.all(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.detailAll(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.pendingAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.storeOrders.all(siteId) })
    },
  })
}

export const useDeleteProductReview = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reviewId: string) => deleteProductReview(siteId, productId, reviewId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.all(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.detailAll(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.pendingAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.storeOrders.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.siteMediaUsage.all(siteId) })
    },
  })
}

export const useUploadProductReviewPhoto = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reviewId, file }: { reviewId: string; file: File }) =>
      uploadProductReviewPhoto(siteId, productId, reviewId, file),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.all(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.siteMediaUsage.all(siteId) })
    },
  })
}

export const useDeleteProductReviewPhoto = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ reviewId, photoPath }: { reviewId: string; photoPath: string }) =>
      deleteProductReviewPhoto(siteId, productId, reviewId, photoPath),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.productReviews.all(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.siteMediaUsage.all(siteId) })
    },
  })
}

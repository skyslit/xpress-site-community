import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  createCoupon,
  deleteCoupon,
  fetchCoupon,
  fetchCouponCategories,
  fetchCouponProducts,
  fetchCouponProductsByIds,
  fetchCouponStats,
  fetchCoupons,
  updateCoupon,
} from '@/features/sites/api/discount-coupons.api'
import type { CreateCouponPayload, StoreCoupon } from '@/features/sites/lib/discount-coupons'

export const useCoupons = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.coupons.all(siteId ?? ''),
    queryFn: () => fetchCoupons(siteId!),
    enabled: Boolean(siteId),
  })

export const useCoupon = (siteId: string | undefined, couponId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.coupons.detail(siteId ?? '', couponId ?? ''),
    queryFn: () => fetchCoupon(siteId!, couponId!),
    enabled: Boolean(siteId && couponId),
    staleTime: 0,
  })

export const useCouponStats = (siteId: string | undefined, couponId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.coupons.stats(siteId ?? '', couponId ?? ''),
    queryFn: () => fetchCouponStats(siteId!, couponId!),
    enabled: Boolean(siteId && couponId),
    staleTime: 0,
  })

export function invalidateCouponUsageQueries(queryClient: QueryClient, siteId: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.coupons.all(siteId) })
  void queryClient.invalidateQueries({ queryKey: queryKeys.coupons.details(siteId) })
  void queryClient.invalidateQueries({ queryKey: queryKeys.coupons.statsAll(siteId) })
}

export const useCouponCategories = (siteId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: queryKeys.coupons.categories(siteId ?? ''),
    queryFn: () => fetchCouponCategories(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const useCouponProducts = (siteId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: queryKeys.coupons.products(siteId ?? ''),
    queryFn: () => fetchCouponProducts(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const useCouponProductsByIds = (
  siteId: string | undefined,
  productIds: string[] | undefined,
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.coupons.productsByIds(siteId ?? '', productIds ?? []),
    queryFn: () => fetchCouponProductsByIds(siteId!, productIds ?? []),
    enabled: Boolean(siteId) && enabled && Boolean(productIds?.length),
  })

const upsertCouponInList = (
  list: StoreCoupon[] | undefined,
  coupon: StoreCoupon,
): StoreCoupon[] => {
  if (!list) return [coupon]
  const idx = list.findIndex((c) => c._id === coupon._id)
  if (idx < 0) return [coupon, ...list]
  return [...list.slice(0, idx), coupon, ...list.slice(idx + 1)]
}

export const useCreateCoupon = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateCouponPayload) => createCoupon(siteId, payload),
    onSuccess: (coupon) => {
      queryClient.setQueryData<StoreCoupon[]>(queryKeys.coupons.all(siteId), (prev) =>
        upsertCouponInList(prev, coupon),
      )
      queryClient.setQueryData(queryKeys.coupons.detail(siteId, coupon._id), coupon)
    },
  })
}

export const useUpdateCoupon = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      couponId,
      payload,
    }: {
      couponId: string
      payload: CreateCouponPayload
    }) => updateCoupon(siteId, couponId, payload),
    onSuccess: (coupon) => {
      queryClient.setQueryData<StoreCoupon[]>(queryKeys.coupons.all(siteId), (prev) =>
        upsertCouponInList(prev, coupon),
      )
      queryClient.setQueryData(queryKeys.coupons.detail(siteId, coupon._id), coupon)
      void queryClient.invalidateQueries({
        queryKey: queryKeys.coupons.stats(siteId, coupon._id),
      })
    },
  })
}

export const useDeleteCoupon = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (couponId: string) => deleteCoupon(siteId, couponId),
    onSuccess: (_data, couponId) => {
      queryClient.setQueryData<StoreCoupon[]>(queryKeys.coupons.all(siteId), (prev) =>
        (prev ?? []).filter((c) => c._id !== couponId),
      )
      queryClient.removeQueries({ queryKey: queryKeys.coupons.detail(siteId, couponId) })
      queryClient.removeQueries({ queryKey: queryKeys.coupons.stats(siteId, couponId) })
    },
  })
}

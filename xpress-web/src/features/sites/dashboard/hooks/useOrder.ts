import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import {
  deleteOrder,
  fetchOrder,
  patchOrderShipping,
  rejectOrderCancellation,
  updateOrderStatus,
} from '@/features/sites/api/store-orders.api'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { queryKeys } from '@/lib/query/keys'
import { invalidateCouponUsageQueries } from './useDiscountCoupons'

export const useOrder = (siteId: string | undefined, orderId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.storeOrders.detail(siteId ?? '', orderId ?? ''),
    queryFn: () => fetchOrder(siteId!, orderId!),
    enabled: Boolean(siteId && orderId),
  })

function invalidateOrderQueries(queryClient: QueryClient, siteId: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.storeOrders.all(siteId) })
  void queryClient.invalidateQueries({ queryKey: queryKeys.storeOrders.lists(siteId) })
}

export const useOrderMutations = (siteId: string, orderId: string) => {
  const queryClient = useQueryClient()
  const orderKey = queryKeys.storeOrders.detail(siteId, orderId)

  const updateStatusMutation = useMutation({
    mutationFn: (payload: { status?: string; paymentStatus?: string }) =>
      updateOrderStatus(siteId, orderId, payload),
    onSuccess: (data) => {
      queryClient.setQueryData(orderKey, data.order)
      invalidateOrderQueries(queryClient, siteId)
      invalidateCouponUsageQueries(queryClient, siteId)
    },
  })

  const rejectCancellationMutation = useMutation({
    mutationFn: (payload: { rejectionReason: string; rejectionReasonId?: string }) =>
      rejectOrderCancellation(siteId, orderId, payload),
    onSuccess: (data, variables) => {
      queryClient.setQueryData<StoreOrder>(orderKey, (prev) =>
        prev
          ? {
              ...prev,
              requestedCancellation: false,
              cancellationRequestedAt: null,
              cancellationRejectionReason: variables.rejectionReason,
              cancellationRejectedAt: data.cancellationRejectedAt,
            }
          : prev,
      )
      invalidateOrderQueries(queryClient, siteId)
    },
  })

  const deleteMutation = useMutation({
    mutationFn: () => deleteOrder(siteId, orderId),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: orderKey })
      invalidateOrderQueries(queryClient, siteId)
      invalidateCouponUsageQueries(queryClient, siteId)
    },
  })

  const patchShippingMutation = useMutation({
    mutationFn: (payload: { courier?: string; trackingId?: string }) =>
      patchOrderShipping(siteId, orderId, payload),
    onSuccess: (data) => {
      queryClient.setQueryData<StoreOrder>(orderKey, (prev) =>
        prev
          ? {
              ...prev,
              shippingSettings: data.shippingSettings,
              updatedAt: data.updatedAt,
            }
          : prev,
      )
    },
  })

  return {
    updateStatusMutation,
    rejectCancellationMutation,
    deleteMutation,
    patchShippingMutation,
  }
}

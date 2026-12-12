import { client } from '@/lib/http/client'
import {
  orderDetailResponseSchema,
  ordersListResponseSchema,
  orderStatisticsResponseSchema,
  updateOrderStatusResponseSchema,
  patchOrderShippingResponseSchema,
  rejectCancellationResponseSchema,
  type ListOrdersParams,
  type OrdersListResponse,
  type OrderStatisticsResponse,
  type StoreOrder,
  type UpdateOrderStatusResponse,
  type PatchOrderShippingResponse,
  type RejectCancellationResponse,
} from './store-orders.schemas'

export const ORDERS_PAGE_SIZE = 20

export const fetchOrders = async (
  siteId: string,
  params: ListOrdersParams = {},
): Promise<OrdersListResponse> => {
  const { data } = await client.get('/sites/v1/store/orders', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? ORDERS_PAGE_SIZE,
      search: params.search || undefined,
      orderStatus: params.orderStatus || undefined,
      paymentStatus: params.paymentStatus || undefined,
      requestedCancellation:
        params.requestedCancellation === true ? 'true' : undefined,
      awaitingRefund: params.awaitingRefund === true ? 'true' : undefined,
      includeCounts: params.includeCounts ? 'true' : undefined,
    },
  })
  return ordersListResponseSchema.parse(data)
}

export const fetchOrder = async (
  siteId: string,
  orderId: string,
): Promise<StoreOrder> => {
  const { data } = await client.get(`/sites/v1/store/orders/${orderId}`, {
    params: { siteId },
  })
  return orderDetailResponseSchema.parse(data).order
}

export const updateOrderStatus = async (
  siteId: string,
  orderId: string,
  payload: { status?: string; paymentStatus?: string },
): Promise<UpdateOrderStatusResponse> => {
  const { data } = await client.put(
    `/sites/v1/store/orders/${orderId}/update-status`,
    { siteId, ...payload },
  )
  return updateOrderStatusResponseSchema.parse(data)
}

export const rejectOrderCancellation = async (
  siteId: string,
  orderId: string,
  payload: { rejectionReason: string; rejectionReasonId?: string },
): Promise<RejectCancellationResponse> => {
  const { data } = await client.post(
    `/sites/v1/store/orders/${orderId}/reject-cancellation`,
    { siteId, ...payload },
  )
  return rejectCancellationResponseSchema.parse(data)
}

export const patchOrderShipping = async (
  siteId: string,
  orderId: string,
  payload: { courier?: string; trackingId?: string },
): Promise<PatchOrderShippingResponse> => {
  const { data } = await client.patch(`/sites/v1/store/orders/${orderId}`, {
    siteId,
    ...payload,
  })
  return patchOrderShippingResponseSchema.parse(data)
}

export const deleteOrder = async (siteId: string, orderId: string): Promise<void> => {
  await client.delete(`/sites/v1/store/orders/${orderId}`, {
    params: { siteId },
  })
}

export const fetchOrderStatistics = async (
  siteId: string,
  params: { startDate: string; endDate: string; timeRange: string },
): Promise<OrderStatisticsResponse> => {
  const { data } = await client.get('/sites/v1/store/orders/statistics', {
    params: {
      siteId,
      startDate: params.startDate,
      endDate: params.endDate,
      timeRange: params.timeRange,
    },
  })
  return orderStatisticsResponseSchema.parse(data)
}

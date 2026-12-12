import type { StoreOrderListItem } from '@/features/sites/api/store-orders.schemas'
import type { ActiveOrder } from './store-dashboard.types'
import { getOrderCustomerName, getOrderItemCount, getOrderTotal } from './orders-list'

function shouldExcludeFromActiveOrders(order: StoreOrderListItem): boolean {
  const status = order.status.toLowerCase()
  const paymentStatus = (order.paymentStatus ?? '').toLowerCase()

  return (
    status === 'delivered' ||
    status === 'refunded' ||
    paymentStatus === 'refunded' ||
    paymentStatus === 'partially_refunded'
  )
}

function toActiveOrder(order: StoreOrderListItem): ActiveOrder {
  return {
    id: order._id,
    orderNumber: order.orderNumber,
    customerName: getOrderCustomerName(order),
    total: getOrderTotal(order),
    status: order.status,
    paymentStatus: order.paymentStatus ?? 'pending',
    itemCount: getOrderItemCount(order),
    orderDate: order.orderDate,
  }
}

export function toActiveOrders(orders: StoreOrderListItem[]): ActiveOrder[] {
  return orders.filter((order) => !shouldExcludeFromActiveOrders(order)).map(toActiveOrder)
}

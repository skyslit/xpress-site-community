import { format, isToday, isValid, isYesterday, parseISO } from 'date-fns'
import { enUS } from 'date-fns/locale'
import type { OrderFilter } from './store-dashboard.types'
import type {
  ListOrdersParams,
  OrderCounts,
  StoreOrder,
  StoreOrderListItem,
} from '@/features/sites/api/store-orders.schemas'
export function ordersFilterToApiParams(
  filter: OrderFilter,
  search: string,
): ListOrdersParams {
  const trimmedSearch = search.trim()
  if (trimmedSearch) {
    return { search: trimmedSearch }
  }

  switch (filter) {
    case 'unconfirmed':
      return { orderStatus: 'placed' }
    case 'unshipped':
      return { orderStatus: 'confirmed' }
    case 'unpaid':
      return { paymentStatus: 'pending' }
    case 'cancelled':
      return { orderStatus: 'cancelled' }
    case 'cancellation_requested':
      return { requestedCancellation: true }
    case 'awaiting_refund':
      return { awaitingRefund: true }
    default:
      return {}
  }
}

export function getOrderFilterCount(
  filter: OrderFilter,
  counts: OrderCounts | undefined,
): number | null {
  if (!counts) return null

  switch (filter) {
    case 'all':
      return counts.all
    case 'unconfirmed':
      return counts.unconfirmed
    case 'unshipped':
      return counts.unshipped
    case 'unpaid':
      return counts.unpaid
    case 'cancelled':
      return counts.cancelled
    case 'cancellation_requested':
      return counts.cancellationRequested
    case 'awaiting_refund':
      return counts.awaitingRefund
  }
}

export function getOrderTotal(order: StoreOrderListItem | StoreOrder): number {
  return order.pricing?.totalWithTax ?? order.pricing?.total ?? 0
}

export function getOrderItemCount(order: StoreOrderListItem): number {
  return order.items?.length ?? 0
}

export function getOrderItemQuantity(order: StoreOrderListItem): number {
  return order.items?.reduce((sum, item) => sum + (item.quantity ?? 0), 0) ?? 0
}

export function getOrderCustomerName(order: StoreOrderListItem): string {
  return order.customerInfo?.name || 'Unknown'
}

export function formatOrderListTime(isoDate: string): string {
  const date = parseISO(isoDate)
  if (!isValid(date)) return ''
  return format(date, 'h:mm a', { locale: enUS }).toLowerCase()
}

export function getOrderDateGroupLabel(isoDate: string): string {
  const date = parseISO(isoDate)
  if (!isValid(date)) return ''
  if (isToday(date)) return 'Today'
  if (isYesterday(date)) return 'Yesterday'
  return format(date, 'MMM d, yyyy', { locale: enUS })
}

export type OrderDateGroup = {
  date: string
  dateLabel: string
  orders: StoreOrderListItem[]
}

export function groupOrdersByDate(orders: StoreOrderListItem[]): OrderDateGroup[] {
  const grouped = new Map<string, StoreOrderListItem[]>()

  for (const order of orders) {
    const date = parseISO(order.orderDate)
    const key = isValid(date) ? date.toDateString() : 'Unknown'
    const list = grouped.get(key) ?? []
    list.push(order)
    grouped.set(key, list)
  }

  return [...grouped.entries()]
    .map(([date, groupOrders]) => ({
      date,
      dateLabel: groupOrders[0] ? getOrderDateGroupLabel(groupOrders[0].orderDate) : date,
      orders: [...groupOrders].sort(
        (a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime(),
      ),
    }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

export const ORDERS_EMPTY_MESSAGES: Record<OrderFilter, string> = {
  all: 'No order found',
  unconfirmed: 'No unconfirmed orders.',
  unshipped: 'No orders waiting to be shipped.',
  unpaid: 'No unpaid orders.',
  cancelled: 'No cancelled orders.',
  cancellation_requested: 'No cancellation requests.',
  awaiting_refund: 'No orders awaiting refund.',
}

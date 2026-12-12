import type { OrderFilter, SalesPeriod } from './store-dashboard.types'

export const formatCurrency = (amount: number): string =>
  amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export { formatOrderDateTime as formatOrderDate } from '@/lib/date'

export const SALES_PERIOD_LABELS: Record<Exclude<SalesPeriod, 'custom'>, string> = {
  today: 'Today',
  last7days: 'Last 7 days',
  last30days: 'Last 30 days',
  thisMonth: 'This month',
}

export const ORDER_FILTER_LABELS: Record<OrderFilter, string> = {
  all: 'All',
  unconfirmed: 'Unconfirmed',
  unshipped: 'Unshipped',
  unpaid: 'Unpaid',
  cancelled: 'Cancelled',
  cancellation_requested: 'Requested cancellation',
  awaiting_refund: 'Pending refund',
}

/** Filters shown as chips on the Orders page */
export const ORDER_LIST_FILTERS = Object.keys(ORDER_FILTER_LABELS) as OrderFilter[]

export const isOrderFilter = (value: string): value is OrderFilter =>
  value in ORDER_FILTER_LABELS

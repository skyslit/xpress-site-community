import type { OrderCounts } from '@/features/sites/api/store-orders.schemas'
import type { ActionAlert } from './store-dashboard.types'

export function buildActionAlerts(
  counts: OrderCounts | undefined,
  pendingReviewsCount: number,
  abandonedCartsCount: number,
): ActionAlert[] {
  const alerts: ActionAlert[] = [
    {
      type: 'new_orders',
      count: counts?.unconfirmed ?? 0,
      filter: 'unconfirmed',
    },
    {
      type: 'to_ship',
      count: counts?.unshipped ?? 0,
      filter: 'unshipped',
    },
    {
      type: 'unpaid',
      count: counts?.unpaid ?? 0,
      filter: 'unpaid',
    },
    {
      type: 'cancellation_requested',
      count: counts?.cancellationRequested ?? 0,
      filter: 'cancellation_requested',
    },
    {
      type: 'awaiting_refund',
      count: counts?.awaitingRefund ?? 0,
      filter: 'awaiting_refund',
    },
    {
      type: 'reviews',
      count: pendingReviewsCount,
    },
    {
      type: 'abandoned_carts',
      count: abandonedCartsCount,
    },
  ]
  return alerts.filter((alert) => alert.count > 0)
}

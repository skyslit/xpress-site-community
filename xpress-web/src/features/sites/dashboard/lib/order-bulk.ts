import type { QueryClient } from '@tanstack/react-query'
import {
  deleteOrder,
  updateOrderStatus,
} from '@/features/sites/api/store-orders.api'
import type { StoreOrderListItem } from '@/features/sites/api/store-orders.schemas'
import { apiErrorMessage, ApiError } from '@/lib/http/errors'
import { queryKeys } from '@/lib/query/keys'
import { runWithConcurrency } from './run-with-concurrency'

const BULK_CONCURRENCY = 4

/** Soft cap for client-side bulk selection (across pages). Page size remains 20. */
export const ORDER_BULK_MAX_SELECTION = 100

export type BulkOrder = {
  id: string
  orderNumber: string
  status: string
  paymentStatus: string
}

export function toBulkOrder(order: StoreOrderListItem): BulkOrder {
  return {
    id: order._id,
    orderNumber: order.orderNumber,
    status: (order.status ?? '').toLowerCase(),
    paymentStatus: (order.paymentStatus ?? 'pending').toLowerCase(),
  }
}

export type OrderBulkAction =
  | 'confirm'
  | 'ship'
  | 'deliver'
  | 'markPaid'
  | 'cancel'
  | 'delete'

export type OrderBulkFieldFailure = {
  field: OrderBulkAction
  message: string
  skipped?: boolean
}

export type OrderBulkItemResult = {
  id: string
  name: string
  success: boolean
  failedFields: OrderBulkFieldFailure[]
  uncertain?: boolean
}

export type OrderBulkBatchResult = {
  action: OrderBulkAction
  successCount: number
  failureCount: number
  skippedCount: number
  items: OrderBulkItemResult[]
  uncertain: boolean
}

export function canBulkConfirm(order: BulkOrder): boolean {
  return order.status === 'placed'
}

export function canBulkMarkShipped(order: BulkOrder): boolean {
  return order.status === 'confirmed'
}

export function canBulkMarkDelivered(order: BulkOrder): boolean {
  return order.status === 'shipped'
}

export function canBulkMarkPaid(order: BulkOrder): boolean {
  return order.paymentStatus === 'pending'
}

export function canBulkCancel(order: BulkOrder): boolean {
  return (
    order.status !== 'delivered' &&
    order.status !== 'cancelled' &&
    order.status !== 'refunded'
  )
}

export type OrderBulkEligibleCounts = {
  confirm: number
  ship: number
  deliver: number
  markPaid: number
  cancel: number
  delete: number
}

export function getOrderBulkEligibleCounts(orders: BulkOrder[]): OrderBulkEligibleCounts {
  let confirm = 0
  let ship = 0
  let deliver = 0
  let markPaid = 0
  let cancel = 0
  for (const order of orders) {
    if (canBulkConfirm(order)) confirm += 1
    if (canBulkMarkShipped(order)) ship += 1
    if (canBulkMarkDelivered(order)) deliver += 1
    if (canBulkMarkPaid(order)) markPaid += 1
    if (canBulkCancel(order)) cancel += 1
  }
  return {
    confirm,
    ship,
    deliver,
    markPaid,
    cancel,
    delete: orders.length,
  }
}

function skipReasonForAction(action: OrderBulkAction, order: BulkOrder): string | null {
  switch (action) {
    case 'confirm':
      return canBulkConfirm(order)
        ? null
        : `Only unconfirmed orders can be confirmed (current: ${order.status || 'unknown'})`
    case 'ship':
      return canBulkMarkShipped(order)
        ? null
        : `Only confirmed orders can be marked shipped (current: ${order.status || 'unknown'})`
    case 'deliver':
      return canBulkMarkDelivered(order)
        ? null
        : `Only shipped orders can be marked delivered (current: ${order.status || 'unknown'})`
    case 'markPaid':
      return canBulkMarkPaid(order)
        ? null
        : `Only pending payments can be marked paid (current: ${order.paymentStatus || 'unknown'})`
    case 'cancel':
      return canBulkCancel(order)
        ? null
        : `This order cannot be cancelled (current: ${order.status || 'unknown'})`
    case 'delete':
      return null
  }
}

function summarizeBatch(
  action: OrderBulkAction,
  items: OrderBulkItemResult[],
): OrderBulkBatchResult {
  let successCount = 0
  let failureCount = 0
  let skippedCount = 0
  let uncertain = false

  for (const item of items) {
    if (item.uncertain) uncertain = true
    const skippedOnly =
      item.failedFields.length > 0 && item.failedFields.every((field) => field.skipped)
    if (skippedOnly) {
      skippedCount += 1
      continue
    }
    if (item.success && item.failedFields.length === 0) {
      successCount += 1
      continue
    }
    failureCount += 1
  }

  return { action, successCount, failureCount, skippedCount, items, uncertain }
}

function emptyItem(order: Pick<BulkOrder, 'id' | 'orderNumber'>): OrderBulkItemResult {
  return {
    id: order.id,
    name: order.orderNumber,
    success: true,
    failedFields: [],
  }
}

function failedItem(
  order: Pick<BulkOrder, 'id' | 'orderNumber'>,
  field: OrderBulkAction,
  error: unknown,
  fallback: string,
): OrderBulkItemResult {
  return {
    ...emptyItem(order),
    success: false,
    failedFields: [{ field, message: apiErrorMessage(error, fallback) }],
    uncertain: isUncertainError(error),
  }
}

function itemsFromSettled(
  identities: Array<Pick<BulkOrder, 'id' | 'orderNumber'>>,
  results: PromiseSettledResult<OrderBulkItemResult>[],
  field: OrderBulkAction,
  fallback: string,
) {
  return results.map((result, index) =>
    result.status === 'fulfilled'
      ? result.value
      : failedItem(identities[index], field, result.reason, fallback),
  )
}

function isUncertainError(error: unknown): boolean {
  return error instanceof ApiError && error.isNetworkError
}

/** Stale selection / illegal transition — server is source of truth. */
function isTransitionRejected(error: unknown): boolean {
  return error instanceof ApiError && error.status === 400
}

async function runStatusAction(options: {
  siteId: string
  orders: BulkOrder[]
  action: Exclude<OrderBulkAction, 'delete'>
  payload: { status?: string; paymentStatus?: string }
  fallback: string
  onProgress?: (completed: number, total: number) => void
}): Promise<OrderBulkBatchResult> {
  const { siteId, orders, action, payload, fallback, onProgress } = options

  const results = await runWithConcurrency(
    orders,
    BULK_CONCURRENCY,
    async (order) => {
      const item = emptyItem(order)
      const skip = skipReasonForAction(action, order)
      if (skip) {
        item.failedFields.push({ field: action, message: skip, skipped: true })
        return item
      }

      try {
        await updateOrderStatus(siteId, order.id, payload)
      } catch (error) {
        if (isTransitionRejected(error)) {
          item.failedFields.push({
            field: action,
            message: apiErrorMessage(error, fallback),
            skipped: true,
          })
          return item
        }
        item.success = false
        item.failedFields.push({
          field: action,
          message: apiErrorMessage(error, fallback),
        })
        item.uncertain = isUncertainError(error)
      }
      return item
    },
    onProgress,
  )

  return summarizeBatch(action, itemsFromSettled(orders, results, action, fallback))
}

const STATUS_BULK_CONFIG: Record<
  Exclude<OrderBulkAction, 'delete'>,
  { payload: { status?: string; paymentStatus?: string }; fallback: string }
> = {
  confirm: { payload: { status: 'confirmed' }, fallback: 'Could not confirm order' },
  ship: { payload: { status: 'shipped' }, fallback: 'Could not mark order as shipped' },
  deliver: { payload: { status: 'delivered' }, fallback: 'Could not mark order as delivered' },
  markPaid: { payload: { paymentStatus: 'paid' }, fallback: 'Could not mark order as paid' },
  cancel: { payload: { status: 'cancelled' }, fallback: 'Could not cancel order' },
}

export function runBulkStatusAction(options: {
  siteId: string
  orders: BulkOrder[]
  action: Exclude<OrderBulkAction, 'delete'>
  onProgress?: (completed: number, total: number) => void
}) {
  const config = STATUS_BULK_CONFIG[options.action]
  return runStatusAction({
    siteId: options.siteId,
    orders: options.orders,
    action: options.action,
    payload: config.payload,
    fallback: config.fallback,
    onProgress: options.onProgress,
  })
}

export async function runBulkDelete(options: {
  siteId: string
  orders: BulkOrder[]
  onProgress?: (completed: number, total: number) => void
}): Promise<OrderBulkBatchResult> {
  const { siteId, orders, onProgress } = options
  const fallback = 'Could not delete order'

  const results = await runWithConcurrency(
    orders,
    BULK_CONCURRENCY,
    async (order) => {
      const item = emptyItem(order)
      try {
        await deleteOrder(siteId, order.id)
      } catch (error) {
        item.success = false
        item.failedFields.push({
          field: 'delete',
          message: apiErrorMessage(error, fallback),
        })
        item.uncertain = isUncertainError(error)
      }
      return item
    },
    onProgress,
  )

  return summarizeBatch('delete', itemsFromSettled(orders, results, 'delete', fallback))
}

export async function invalidateAfterOrderBulk(queryClient: QueryClient, siteId: string) {
  // `all` covers counts (`['store-orders', siteId, …]`). Lists use a different prefix.
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: queryKeys.storeOrders.all(siteId) }),
    queryClient.invalidateQueries({ queryKey: queryKeys.storeOrders.lists(siteId) }),
  ])
}

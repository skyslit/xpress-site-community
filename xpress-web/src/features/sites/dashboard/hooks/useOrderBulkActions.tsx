import { useEffect, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { tinykeys } from 'tinykeys'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { OrdersBulkActionResultDialog } from '../components/orders/bulk/OrdersBulkActionResultDialog'
import { OrdersBulkActionsBar } from '../components/orders/bulk/OrdersBulkActionsBar'
import {
  getOrderBulkEligibleCounts,
  invalidateAfterOrderBulk,
  runBulkDelete,
  runBulkStatusAction,
  type BulkOrder,
  type OrderBulkAction,
  type OrderBulkBatchResult,
  type OrderBulkItemResult,
} from '../lib/order-bulk'
import { invalidateCouponUsageQueries } from './useDiscountCoupons'

type ConfirmKind = OrderBulkAction

function orderLabel(count: number) {
  return `${count} ${count === 1 ? 'order' : 'orders'}`
}

type UseOrderBulkActionsOptions = {
  siteId: string
  selectedOrders: BulkOrder[]
  pageSelectedCount?: number
  onClearSelection: () => void
  onRetainSelection: (ids: string[]) => void
  onSelectAllPage: () => void
}

function buildConfirmCopy(
  kind: ConfirmKind,
  selectedCount: number,
  eligibleCount: number,
): { title: string; description: string; confirmLabel: string } {
  const skipped = selectedCount - eligibleCount
  const eligibleText = orderLabel(eligibleCount)
  const skipNote =
    skipped > 0
      ? ` ${skipped} ${skipped === 1 ? 'order' : 'orders'} in this selection will be skipped.`
      : ''

  switch (kind) {
    case 'confirm':
      return {
        title: `Confirm ${eligibleText}?`,
        description: `${eligibleText} will be marked as confirmed.${skipNote}`,
        confirmLabel: 'Confirm',
      }
    case 'ship':
      return {
        title: `Mark ${eligibleText} as shipped?`,
        description: `${eligibleText} will be marked as shipped.${skipNote}`,
        confirmLabel: 'Mark shipped',
      }
    case 'deliver':
      return {
        title: `Mark ${eligibleText} as delivered?`,
        description: `${eligibleText} will be marked as delivered.${skipNote}`,
        confirmLabel: 'Mark delivered',
      }
    case 'markPaid':
      return {
        title: `Mark ${eligibleText} as paid?`,
        description: `${eligibleText} with pending payment will be marked as paid.${skipNote}`,
        confirmLabel: 'Mark as paid',
      }
    case 'cancel':
      return {
        title: `Cancel ${eligibleText}?`,
        description: `${eligibleText} will be cancelled. Stock and coupons may be adjusted where applicable.${skipNote}`,
        confirmLabel: 'Cancel orders',
      }
    case 'delete':
      return {
        title: `Delete ${orderLabel(selectedCount)} permanently?`,
        description: 'This permanently deletes the selected orders. This cannot be undone.',
        confirmLabel: 'Delete',
      }
  }
}

function itemNeedsRetry(item: OrderBulkItemResult) {
  return !item.success || item.failedFields.length > 0 || Boolean(item.uncertain)
}

export function useOrderBulkActions({
  siteId,
  selectedOrders,
  pageSelectedCount,
  onClearSelection,
  onRetainSelection,
  onSelectAllPage,
}: UseOrderBulkActionsOptions) {
  const queryClient = useQueryClient()
  const processingRef = useRef(false)
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null)
  const [confirmKind, setConfirmKind] = useState<ConfirmKind | null>(null)
  const [result, setResult] = useState<OrderBulkBatchResult | null>(null)

  const selectedCount = selectedOrders.length
  const eligible = useMemo(
    () => getOrderBulkEligibleCounts(selectedOrders),
    [selectedOrders],
  )

  const finishBatch = async (batch: OrderBulkBatchResult) => {
    await invalidateAfterOrderBulk(queryClient, siteId)
    if (batch.action === 'cancel' || batch.action === 'delete') {
      invalidateCouponUsageQueries(queryClient, siteId)
    }

    const failedIds = batch.items.filter(itemNeedsRetry).map((item) => item.id)
    if (failedIds.length === 0) onClearSelection()
    else onRetainSelection(failedIds)

    setConfirmKind(null)
    setProgress(null)
    processingRef.current = false
    setProcessing(false)

    const allClean =
      batch.failureCount === 0 && batch.skippedCount === 0 && !batch.uncertain
    if (allClean) {
      const count = batch.successCount
      const labels: Record<ConfirmKind, string> = {
        confirm: `Confirmed ${orderLabel(count)}`,
        ship: `Marked ${orderLabel(count)} as shipped`,
        deliver: `Marked ${orderLabel(count)} as delivered`,
        markPaid: `Marked ${orderLabel(count)} as paid`,
        cancel: `Cancelled ${orderLabel(count)}`,
        delete: `Deleted ${orderLabel(count)}`,
      }
      toast.success(labels[batch.action])
      return
    }

    setResult(batch)
  }

  const runGuarded = async (fn: () => Promise<OrderBulkBatchResult>) => {
    if (processingRef.current) return
    processingRef.current = true
    setProcessing(true)
    setProgress({ completed: 0, total: selectedOrders.length })
    try {
      const batch = await fn()
      await finishBatch(batch)
    } catch {
      await invalidateAfterOrderBulk(queryClient, siteId)
      processingRef.current = false
      setProcessing(false)
      setProgress(null)
      setConfirmKind(null)
      toast.error('Something went wrong. The list was refreshed. Try again.')
    }
  }

  useEffect(() => {
    const dialogOpen = confirmKind !== null || result !== null

    return tinykeys(window, {
      Escape: (event) => {
        if (processing || dialogOpen || selectedCount <= 0) return
        const target = event.target
        if (
          target instanceof HTMLElement &&
          target.closest('input, textarea, [contenteditable=true]')
        ) {
          return
        }
        event.preventDefault()
        onClearSelection()
      },
      '$mod+a': (event) => {
        if (processing || dialogOpen) return
        const target = event.target
        if (
          target instanceof HTMLElement &&
          target.closest('input, textarea, [contenteditable=true]')
        ) {
          return
        }
        event.preventDefault()
        onSelectAllPage()
      },
    })
  }, [
    confirmKind,
    onClearSelection,
    onSelectAllPage,
    processing,
    result,
    selectedCount,
  ])

  const onProgress = (completed: number, total: number) => setProgress({ completed, total })

  const openConfirm = (kind: ConfirmKind) => {
    if (eligible[kind] <= 0) {
      toast.message('No eligible orders in this selection')
      return
    }
    setConfirmKind(kind)
  }

  const handleConfirm = () => {
    const kind = confirmKind
    if (!kind) return

    if (kind === 'delete') {
      void runGuarded(() => runBulkDelete({ siteId, orders: selectedOrders, onProgress }))
      return
    }

    void runGuarded(() =>
      runBulkStatusAction({ siteId, orders: selectedOrders, action: kind, onProgress }),
    )
  }

  const progressLabel = progress
    ? `Updating ${progress.completed} of ${progress.total}`
    : null

  const copy = confirmKind
    ? buildConfirmCopy(confirmKind, selectedOrders.length, eligible[confirmKind])
    : null

  const bar = (
    <OrdersBulkActionsBar
      selectedCount={selectedCount}
      pageSelectedCount={pageSelectedCount}
      processing={processing}
      progressLabel={progressLabel}
      eligible={eligible}
      onConfirm={() => openConfirm('confirm')}
      onMarkShipped={() => openConfirm('ship')}
      onMarkDelivered={() => openConfirm('deliver')}
      onMarkPaid={() => openConfirm('markPaid')}
      onCancel={() => openConfirm('cancel')}
      onDelete={() => openConfirm('delete')}
      onClear={onClearSelection}
    />
  )

  const dialogs = (
    <>
      <ConfirmDialog
        open={confirmKind !== null}
        onOpenChange={(open) => {
          if (!open && !processing) setConfirmKind(null)
        }}
        title={copy?.title ?? ''}
        description={copy?.description}
        confirmLabel={copy?.confirmLabel}
        variant={confirmKind === 'delete' || confirmKind === 'cancel' ? 'destructive' : 'default'}
        loading={processing}
        onConfirm={handleConfirm}
      />
      <OrdersBulkActionResultDialog
        open={result !== null}
        onOpenChange={(open) => {
          if (!open) setResult(null)
        }}
        result={result}
      />
    </>
  )

  return { processing, bar, dialogs, selectedCount }
}

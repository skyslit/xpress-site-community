import {
  BanknoteIcon,
  CheckIcon,
  CircleXIcon,
  PackageCheckIcon,
  Trash2Icon,
  TruckIcon,
  XIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { OrderBulkEligibleCounts } from '../../../lib/order-bulk'

type OrdersBulkActionsBarProps = {
  selectedCount: number
  pageSelectedCount?: number
  processing: boolean
  progressLabel?: string | null
  eligible: OrderBulkEligibleCounts
  onConfirm: () => void
  onMarkShipped: () => void
  onMarkDelivered: () => void
  onMarkPaid: () => void
  onCancel: () => void
  onDelete: () => void
  onClear: () => void
}

export const OrdersBulkActionsBar = ({
  selectedCount,
  pageSelectedCount,
  processing,
  progressLabel,
  eligible,
  onConfirm,
  onMarkShipped,
  onMarkDelivered,
  onMarkPaid,
  onCancel,
  onDelete,
  onClear,
}: OrdersBulkActionsBarProps) => {
  if (selectedCount <= 0) return null

  const acrossPages =
    pageSelectedCount != null && pageSelectedCount < selectedCount
      ? pageSelectedCount === 0
        ? ' · none on this page'
        : ` · ${pageSelectedCount} on this page`
      : ''

  return (
    <div
      role="toolbar"
      aria-label="Bulk actions"
      className="sticky top-0 z-10 flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-background/95 px-3 py-2.5 shadow-sm backdrop-blur supports-backdrop-filter:bg-background/80 sm:flex-row sm:items-center"
    >
      <div className="flex min-w-0 shrink-0 items-center justify-between gap-2 sm:justify-start">
        <div className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
          <span className="font-inter text-sm font-medium whitespace-nowrap text-foreground">
            {selectedCount} selected{acrossPages}
          </span>
          {progressLabel ? (
            <span className="font-inter text-xs text-muted-foreground sm:text-sm" aria-live="polite">
              {progressLabel}
            </span>
          ) : null}
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClear}
          disabled={processing}
          className="shrink-0 sm:hidden"
          aria-label="Clear selection"
        >
          <XIcon aria-hidden="true" />
          Clear
        </Button>
      </div>

      <span className="hidden h-4 w-px shrink-0 bg-border sm:block" aria-hidden="true" />

      <div className="-mx-1 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto overscroll-x-contain px-1 pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onConfirm}
          disabled={processing || eligible.confirm === 0}
          title={
            eligible.confirm === 0
              ? 'No unconfirmed orders in this selection'
              : `Confirm ${eligible.confirm} eligible`
          }
        >
          <CheckIcon aria-hidden="true" />
          Confirm
          {eligible.confirm > 0 && eligible.confirm < selectedCount ? (
            <span className="tabular-nums text-muted-foreground">({eligible.confirm})</span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onMarkShipped}
          disabled={processing || eligible.ship === 0}
          title={
            eligible.ship === 0
              ? 'No confirmed orders in this selection'
              : `Mark ${eligible.ship} eligible as shipped`
          }
        >
          <TruckIcon aria-hidden="true" />
          <span className="hidden sm:inline">Mark shipped</span>
          <span className="sm:hidden">Ship</span>
          {eligible.ship > 0 && eligible.ship < selectedCount ? (
            <span className="tabular-nums text-muted-foreground">({eligible.ship})</span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onMarkDelivered}
          disabled={processing || eligible.deliver === 0}
          title={
            eligible.deliver === 0
              ? 'No shipped orders in this selection'
              : `Mark ${eligible.deliver} eligible as delivered`
          }
        >
          <PackageCheckIcon aria-hidden="true" />
          <span className="hidden sm:inline">Mark delivered</span>
          <span className="sm:hidden">Deliver</span>
          {eligible.deliver > 0 && eligible.deliver < selectedCount ? (
            <span className="tabular-nums text-muted-foreground">({eligible.deliver})</span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onMarkPaid}
          disabled={processing || eligible.markPaid === 0}
          title={
            eligible.markPaid === 0
              ? 'No unpaid orders in this selection'
              : `Mark ${eligible.markPaid} eligible as paid`
          }
        >
          <BanknoteIcon aria-hidden="true" />
          <span className="hidden sm:inline">Mark as paid</span>
          <span className="sm:hidden">Paid</span>
          {eligible.markPaid > 0 && eligible.markPaid < selectedCount ? (
            <span className="tabular-nums text-muted-foreground">({eligible.markPaid})</span>
          ) : null}
        </Button>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={onCancel}
          disabled={processing || eligible.cancel === 0}
          title={
            eligible.cancel === 0
              ? 'No cancellable orders in this selection'
              : `Cancel ${eligible.cancel} eligible`
          }
        >
          <CircleXIcon aria-hidden="true" />
          Cancel
          {eligible.cancel > 0 && eligible.cancel < selectedCount ? (
            <span className="tabular-nums text-muted-foreground">({eligible.cancel})</span>
          ) : null}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 text-destructive hover:text-destructive"
          onClick={onDelete}
          disabled={processing || eligible.delete === 0}
        >
          <Trash2Icon aria-hidden="true" />
          Delete
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClear}
          disabled={processing}
          className="hidden shrink-0 sm:inline-flex"
          aria-label="Clear selection"
        >
          <XIcon aria-hidden="true" />
          Clear
        </Button>
      </div>
    </div>
  )
}

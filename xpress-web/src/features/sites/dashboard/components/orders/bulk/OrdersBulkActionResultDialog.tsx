import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { OrderBulkAction, OrderBulkBatchResult } from '../../../lib/order-bulk'

type OrdersBulkActionResultDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  result: OrderBulkBatchResult | null
}

const ACTION_LABELS: Record<OrderBulkAction, string> = {
  confirm: 'confirm',
  ship: 'mark shipped',
  deliver: 'mark delivered',
  markPaid: 'mark paid',
  cancel: 'cancel',
  delete: 'delete',
}

export const OrdersBulkActionResultDialog = ({
  open,
  onOpenChange,
  result,
}: OrdersBulkActionResultDialogProps) => {
  if (!result) return null

  const verb = ACTION_LABELS[result.action]
  const failedItems = result.items.filter(
    (item) => item.failedFields.length > 0 || !item.success,
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 px-6 pt-6 pb-2">
          <DialogTitle>Bulk {verb} results</DialogTitle>
          <DialogDescription>
            {result.successCount} succeeded
            {result.skippedCount > 0 ? `, ${result.skippedCount} skipped` : ''}
            {result.failureCount > 0 ? `, ${result.failureCount} failed` : ''}.
            {result.uncertain
              ? ' The list was refreshed. Check those orders before retrying.'
              : ''}
          </DialogDescription>
        </DialogHeader>

        <ul className="min-h-0 flex-1 space-y-3 overflow-y-auto px-6 py-3">
          {failedItems.map((item) => (
            <li key={item.id} className="rounded-lg border border-border px-3 py-2.5">
              <p className="font-inter text-sm font-medium text-foreground">{item.name}</p>
              {item.failedFields.length > 0 ? (
                <ul className="mt-1 space-y-0.5">
                  {item.failedFields.map((field) => (
                    <li
                      key={`${item.id}-${field.field}-${field.message}`}
                      className="font-inter text-xs text-muted-foreground"
                    >
                      {field.skipped ? 'Skipped' : 'Failed'} {ACTION_LABELS[field.field]}:{' '}
                      {field.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>

        <DialogFooter className="shrink-0 border-t border-border px-6 py-4">
          <Button type="button" onClick={() => onOpenChange(false)}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

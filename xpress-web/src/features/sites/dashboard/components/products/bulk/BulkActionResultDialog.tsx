import { Link } from 'react-router-dom'
import { ChevronRightIcon, TagIcon } from 'lucide-react'
import { siteOffersPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { BulkAction, BulkBatchResult, BulkField } from '../../../lib/product-bulk'

type BulkActionResultDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  slug: string
  result: BulkBatchResult | null
}

const ACTION_LABELS: Record<BulkAction, string> = {
  edit: 'update',
  duplicate: 'duplicate',
  publish: 'publish',
  unpublish: 'unpublish',
  delete: 'delete',
  unlink: 'unlink',
}

const FIELD_LABELS: Record<BulkField, string> = {
  price: 'price',
  originalPrice: 'compare-at price',
  stock: 'stock',
  category: 'category',
  duplicate: 'duplicate',
  publish: 'publish',
  unpublish: 'unpublish',
  delete: 'delete',
  unlink: 'unlink',
}

export const BulkActionResultDialog = ({
  open,
  onOpenChange,
  slug,
  result,
}: BulkActionResultDialogProps) => {
  if (!result) return null

  const verb = ACTION_LABELS[result.action]
  const failedItems = result.items.filter(
    (item) =>
      item.failedFields.length > 0 || item.blockedOffers.length > 0 || !item.success,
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
              ? ' The list was refreshed. Check the catalog before retrying so you do not create a second copy.'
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
                      {field.skipped ? 'Skipped' : 'Failed'}{' '}
                      {FIELD_LABELS[field.field]}: {field.message}
                    </li>
                  ))}
                </ul>
              ) : null}
              {item.blockedOffers.length > 0 ? (
                <ul className="mt-2 space-y-2">
                  {item.blockedOffers.map((offer) => (
                    <li key={offer._id}>
                      <Link
                        to={siteOffersPath(slug, `combos/${offer._id}`)}
                        onClick={() => onOpenChange(false)}
                        className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2.5 transition-colors hover:bg-muted"
                      >
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                          <TagIcon className="size-4 text-foreground" aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-foreground">
                            {offer.name}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {offer.type === 'buy_get' ? 'Buy / Get offer' : 'Combo offer'}
                          </span>
                        </span>
                        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
                      </Link>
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

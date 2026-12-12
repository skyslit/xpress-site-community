import { useEffect, useState } from 'react'
import { PackageIcon } from 'lucide-react'
import { useDialogSearch } from '../../hooks/useDialogSearch'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CatalogProductThumbnail } from '../store/CatalogProductThumbnail'
import { ProductSearchInput } from '../store/ProductSearchInput'
import { formatProductPrice } from '@/features/sites/lib/collections'
import { useCatalogProducts } from '../../hooks/useCollections'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { cn } from '@/lib/utils'

type AddCategoryProductsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  existingProductIds: Set<string>
  confirming?: boolean
  onConfirm: (selectedIds: string[]) => void
}

export const AddCategoryProductsDialog = ({
  open,
  onOpenChange,
  siteId,
  existingProductIds,
  confirming = false,
  onConfirm,
}: AddCategoryProductsDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const { searchQuery, setSearchQuery, debouncedSearch } = useDialogSearch(open)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!open) return
    setSelectedIds(new Set(existingProductIds))
  }, [open, existingProductIds])

  const { data, isPending, isFetching } = useCatalogProducts(
    siteId,
    { search: debouncedSearch, page: 1, limit: 50 },
    open,
  )

  const results = data?.products ?? []

  const toggle = (productId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(productId)) next.delete(productId)
      else next.add(productId)
      return next
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-h-[70vh] sm:max-w-xl">
        <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-4 text-left">
          <DialogTitle>Add/Remove Products</DialogTitle>
          <DialogDescription>
            Select products to include in this category, then confirm.
          </DialogDescription>
        </DialogHeader>

        <div className="shrink-0 border-b border-border px-4 py-3">
          <ProductSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            autoFocus
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
          {isPending || isFetching ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Loading products…
            </p>
          ) : results.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <PackageIcon className="size-10 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">No Products Found</p>
              <p className="text-xs text-muted-foreground">
                {debouncedSearch.trim()
                  ? `No products match "${debouncedSearch}"`
                  : 'No products available'}
              </p>
            </div>
          ) : (
            <ul className="space-y-3">
              {results.map((product) => {
                const selected = selectedIds.has(product._id)
                return (
                  <li key={product._id}>
                    <button
                      type="button"
                      onClick={() => toggle(product._id)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 text-left transition-colors hover:bg-muted/40',
                        selected && 'border-foreground/20 bg-muted/30',
                      )}
                    >
                      <CatalogProductThumbnail
                        siteId={siteId}
                        imageId={product.images?.[0]}
                        className="size-15 rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-base font-semibold text-foreground">
                          {product.name}
                        </p>
                        <p className="mt-0.5 text-sm text-muted-foreground">
                          {formatProductPrice(product.price, currencySymbol)}
                        </p>
                      </div>
                      <Checkbox
                        checked={selected}
                        tabIndex={-1}
                        className="pointer-events-none size-5"
                        aria-hidden="true"
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        <DialogFooter className="shrink-0 border-t border-border px-4 py-3 sm:justify-stretch">
          <Button
            type="button"
            className="w-full"
            loading={confirming}
            onClick={() => onConfirm(Array.from(selectedIds))}
          >
            Confirm Selection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

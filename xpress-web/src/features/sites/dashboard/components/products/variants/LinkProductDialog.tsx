import { useEffect, useMemo, useState } from 'react'
import { CheckIcon } from 'lucide-react'
import { useDialogSearch } from '../../../hooks/useDialogSearch'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { CatalogProductThumbnail } from '../../store/CatalogProductThumbnail'
import { ProductSearchInput } from '../../store/ProductSearchInput'
import { useCatalogProducts } from '../../../hooks/useCollections'
import { formatProductPrice } from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type LinkProductDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  currentProductId: string
  excludeProductIds: Set<string>
  loading?: boolean
  mappingLabel?: string
  onConfirm: (productId: string) => void
}

export const LinkProductDialog = ({
  open,
  onOpenChange,
  siteId,
  currentProductId,
  excludeProductIds,
  loading = false,
  mappingLabel,
  onConfirm,
}: LinkProductDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const { searchQuery, setSearchQuery, debouncedSearch } = useDialogSearch(open)
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) setSelectedProductId(null)
  }, [open])

  const { data, isPending, isFetching } = useCatalogProducts(
    siteId,
    { search: debouncedSearch, page: 1, limit: 50 },
    open,
  )

  const results = useMemo(() => {
    const products = (data?.products ?? []).filter(
      (product) => !excludeProductIds.has(product._id),
    )
    return [...products].sort((a, b) => {
      if (a._id === currentProductId) return -1
      if (b._id === currentProductId) return 1
      return 0
    })
  }, [currentProductId, data?.products, excludeProductIds])

  return (
    <Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
      <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-lg" showCloseButton={!loading}>
        <DialogHeader>
          <DialogTitle>Select a product to link:</DialogTitle>
          <DialogDescription>
            {mappingLabel
              ? `Choose a product for “${mappingLabel}”.`
              : 'Choose a product to link to this variant combination.'}
          </DialogDescription>
        </DialogHeader>

        <ProductSearchInput value={searchQuery} onChange={setSearchQuery} className="[&_input]:pl-8" />

        <div className="max-h-72 space-y-1 overflow-y-auto">
          {isPending || isFetching ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Loading products...</p>
          ) : results.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No products found.</p>
          ) : (
            results.map((product) => {
              const isSelected = selectedProductId === product._id
              const isCurrentProduct = product._id === currentProductId

              return (
                <button
                  key={product._id}
                  type="button"
                  onClick={() => setSelectedProductId(product._id)}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-left transition-colors',
                    isSelected
                      ? 'border-primary bg-primary/5'
                      : 'border-border hover:border-foreground/20',
                  )}
                >
                  <CatalogProductThumbnail
                    siteId={siteId}
                    imageId={product.images?.[0]}
                    size="sm"
                    className="rounded-md"
                  />
                  <div className="min-w-0 flex-1">
                    {isCurrentProduct ? (
                      <span className="mb-1.5 inline-block rounded-full bg-[#407BFF] px-2 py-0.5 font-inter text-[11px] font-semibold text-white">
                        Current product
                      </span>
                    ) : null}
                    <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatProductPrice(product.price, currencySymbol)}
                    </p>
                  </div>
                  {isSelected ? (
                    <CheckIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
                  ) : null}
                </button>
              )
            })
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={() => selectedProductId && onConfirm(selectedProductId)}
            loading={loading}
            disabled={!selectedProductId}
          >
            Link Product
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

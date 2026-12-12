import { useMemo } from 'react'
import { CheckIcon, PlusIcon } from 'lucide-react'
import { useDialogSearch } from '../../../hooks/useDialogSearch'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { CatalogProductThumbnail } from '../../store/CatalogProductThumbnail'
import { ProductSearchInput } from '../../store/ProductSearchInput'
import {
  formatProductPrice,
  formatProductStockSuffix,
  type CollectionProduct,
} from '@/features/sites/lib/collections'
import { useCatalogProducts } from '../../../hooks/useCollections'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type AddCollectionProductsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  existingProductIds: Set<string>
  addingProductId?: string | null
  onAdd: (product: CollectionProduct) => void
  description?: string
}

export const AddCollectionProductsDialog = ({
  open,
  onOpenChange,
  siteId,
  existingProductIds,
  addingProductId,
  onAdd,
  description = 'Search your catalog and add products to this collection.',
}: AddCollectionProductsDialogProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const { searchQuery, setSearchQuery, debouncedSearch } = useDialogSearch(open)

  const { data, isPending, isFetching } = useCatalogProducts(
    siteId,
    { search: debouncedSearch, page: 1, limit: 50 },
    open,
  )

  const results = useMemo(() => data?.products ?? [], [data?.products])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-h-[70vh] sm:max-w-xl">
        <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-4 text-left">
          <DialogTitle>Add products</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="shrink-0 border-b border-border px-4 py-3">
          <ProductSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            autoFocus
          />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {isPending || isFetching ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              Loading products…
            </p>
          ) : results.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              No products match your search.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {results.map((product) => {
                const added = existingProductIds.has(product._id)
                const busy = addingProductId === product._id
                const stockSuffix = formatProductStockSuffix(product)
                return (
                  <li key={product._id} className="flex items-center gap-3 px-4 py-3">
                    <CatalogProductThumbnail
                      siteId={siteId}
                      imageId={product.images?.[0]}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {product.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatProductPrice(product.price, currencySymbol)}
                        {stockSuffix ? ` · ${stockSuffix}` : null}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={added ? 'secondary' : 'outline'}
                      className="h-8 gap-1.5"
                      disabled={added || busy}
                      loading={busy}
                      onClick={() => onAdd(product)}
                    >
                      {added ? (
                        <>
                          <CheckIcon className="size-3.5" aria-hidden="true" />
                          Added
                        </>
                      ) : (
                        <>
                          <PlusIcon className="size-3.5" aria-hidden="true" />
                          Add
                        </>
                      )}
                    </Button>
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}

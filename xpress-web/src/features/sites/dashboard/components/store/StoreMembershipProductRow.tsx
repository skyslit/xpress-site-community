import { Trash2Icon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CatalogProductThumbnail } from './CatalogProductThumbnail'
import {
  formatProductPrice,
  formatProductStockSuffix,
  type CollectionProduct,
} from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

type StoreMembershipProductRowProps = {
  siteId: string
  product: CollectionProduct
  removing?: boolean
  onRemove: () => void
}

export const StoreMembershipProductRow = ({
  siteId,
  product,
  removing = false,
  onRemove,
}: StoreMembershipProductRowProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const stockSuffix = formatProductStockSuffix(product)

  return (
    <li className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/40">
      <CatalogProductThumbnail siteId={siteId} imageId={product.images?.[0]} />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="truncate text-sm font-medium text-foreground">{product.name}</p>
        <p className="text-xs text-muted-foreground">
          {formatProductPrice(product.price, currencySymbol)}
          {stockSuffix ? (
            <>
              <span className="mx-1.5 text-border">·</span>
              {stockSuffix}
            </>
          ) : null}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0 text-muted-foreground hover:text-destructive"
        aria-label={`Remove ${product.name}`}
        loading={removing}
        onClick={onRemove}
      >
        <Trash2Icon className="size-4" aria-hidden="true" />
      </Button>
    </li>
  )
}

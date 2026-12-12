import { Link } from 'react-router-dom'
import { formatProductPrice } from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { formatCompactMetric } from '../../lib/social/format-compact-metric'
import { isProductOutOfStock } from '@/features/sites/lib/product-stock'
import { getProductThumbnailUrl, type StoreProduct } from '@/features/sites/lib/products'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { selectionToggleProps } from '../../hooks/usePageSelection'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

/** Ionicons `bag-outline`. */
const BagOutlineIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 512 512" className={className} aria-hidden="true">
    <path
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={32}
      d="M80 176a16 16 0 00-16 16v216c0 30.24 25.76 56 56 56h272c30.24 0 56-24.51 56-54.75V192a16 16 0 00-16-16zM160 176v-32a96 96 0 0196-96h0a96 96 0 0196 96v32"
    />
  </svg>
)

type ProductsTableProps = {
  products: StoreProduct[]
  siteId: string
  productHref: (productId: string) => string
  selectedIds: Set<string>
  headerChecked: boolean | 'indeterminate'
  selectionDisabled?: boolean
  onSelect: (productId: string, modifiers: { shiftKey: boolean; metaKey: boolean }) => void
  onToggleSelect: (productId: string, shiftKey: boolean) => void
  onToggleSelectAll: (checked: boolean) => void
  onOpenProduct: (productId: string) => void
}

const StockStatusBadge = ({ product }: { product: StoreProduct }) => {
  if (product.isDigital && !product.inStock) {
    return (
      <Badge variant="destructive" className="font-plex text-[10px] tracking-wide">
        UNAVAILABLE
      </Badge>
    )
  }

  const outOfStock = isProductOutOfStock(product)

  return (
    <Badge
      variant={outOfStock ? 'destructive' : 'secondary'}
      className={
        outOfStock
          ? 'font-plex text-[10px] tracking-wide'
          : 'bg-emerald-500/10 font-plex text-[10px] tracking-wide text-emerald-700 dark:text-emerald-400'
      }
    >
      {outOfStock ? 'OUT OF STOCK' : 'IN STOCK'}
    </Badge>
  )
}

export const ProductsTable = ({
  products,
  siteId,
  productHref,
  selectedIds,
  headerChecked,
  selectionDisabled = false,
  onSelect,
  onToggleSelect,
  onToggleSelectAll,
  onOpenProduct,
}: ProductsTableProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  return (
  <div className="overflow-hidden rounded-lg border border-border">
    <Table>
      <TableHeader>
        <TableRow className="bg-muted/50 hover:bg-muted/50">
          <TableHead className="w-10">
            <Checkbox
              checked={headerChecked}
              disabled={selectionDisabled}
              aria-label="Select all on this page"
              onCheckedChange={(value) => onToggleSelectAll(value === true)}
            />
          </TableHead>
          <TableHead>Product</TableHead>
          <TableHead>Price</TableHead>
          <TableHead>Stock</TableHead>
          <TableHead>Views</TableHead>
          <TableHead>Cart</TableHead>
          <TableHead>Orders</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {products.map((product) => {
          const imageUrl = getProductThumbnailUrl(siteId, product)
          const selected = selectedIds.has(product._id)
          return (
            <TableRow
              key={product._id}
              className="cursor-pointer"
              data-state={selected ? 'selected' : undefined}
              tabIndex={0}
              onClick={(event) => {
                if (selectionDisabled) return
                onSelect(product._id, {
                  shiftKey: event.shiftKey,
                  metaKey: event.metaKey || event.ctrlKey,
                })
              }}
              onDoubleClick={() => {
                if (selectionDisabled) return
                onOpenProduct(product._id)
              }}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || selectionDisabled) return
                const target = event.target
                if (
                  target instanceof HTMLElement &&
                  target.closest('a, input, button, [role=checkbox]')
                ) {
                  return
                }
                event.preventDefault()
                onOpenProduct(product._id)
              }}
            >
              <TableCell
                className="w-10"
                onClick={(event) => event.stopPropagation()}
              >
                <Checkbox
                  checked={selected}
                  disabled={selectionDisabled}
                  aria-label={`Select ${product.name}`}
                  {...selectionToggleProps(selectionDisabled, (shiftKey) =>
                    onToggleSelect(product._id, shiftKey),
                  )}
                />
              </TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex items-center gap-3">
                  <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden bg-muted">
                    {imageUrl ? (
                      <img src={imageUrl} alt="" className="size-full object-cover" />
                    ) : (
                      <BagOutlineIcon className="size-5 text-muted-foreground" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-col gap-1">
                    <Link
                      to={productHref(product._id)}
                      onClick={(event) => event.stopPropagation()}
                      className="font-plex line-clamp-2 text-sm font-medium text-foreground hover:underline"
                    >
                      {product.name}
                    </Link>
                    {product.isDigital ? (
                      <span className="w-fit rounded bg-action px-2 py-0.5 font-plex text-[10px] font-semibold tracking-wide text-action-foreground">
                        DIGITAL
                      </span>
                    ) : null}
                  </div>
                </div>
              </TableCell>
              <TableCell className="font-inter text-sm text-foreground">
                {formatProductPrice(product.price, currencySymbol)}
              </TableCell>
              <TableCell>
                <StockStatusBadge product={product} />
              </TableCell>
              <TableCell className="font-inter text-sm tabular-nums text-foreground">
                {formatCompactMetric(product.totalViews ?? 0)}
              </TableCell>
              <TableCell className="font-inter text-sm tabular-nums text-foreground">
                {formatCompactMetric(product.totalAddedToCart ?? 0)}
              </TableCell>
              <TableCell className="font-inter text-sm tabular-nums text-foreground">
                {formatCompactMetric(product.totalPurchases ?? 0)}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  </div>
  )
}

import { PlusIcon } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import stockInfoIcon from '@/assets/icons/stock-info.png'
import {
  getProductDisplayStock,
  isProductOutOfStock,
} from '@/features/sites/lib/product-stock'
import type { ProductDetail } from '../../../lib/product-detail'

type ProductStockSectionProps = {
  product: ProductDetail
  onAddStock: () => void
}

export const ProductStockBadge = ({ product }: { product: ProductDetail }) => {
  if (product.isDigital) return null

  const outOfStock = isProductOutOfStock(product)

  return (
    <Badge
      variant={outOfStock ? 'destructive' : 'secondary'}
      className={
        outOfStock
          ? undefined
          : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
      }
    >
      {outOfStock ? 'OUT OF STOCK' : 'IN STOCK'}
    </Badge>
  )
}

export const ProductStockSection = ({ product, onAddStock }: ProductStockSectionProps) => {
  if (product.isDigital) return null

  const totalStock = getProductDisplayStock(product)
  const hasOptions = Boolean(product.hasProductOptions && product.productOptions?.length)
  const label = hasOptions ? `${totalStock} available in total` : `${totalStock} available`

  return (
    <div className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-[#E2E2E2] bg-[#FAFAFA] py-2 pr-3 pl-4 dark:border-border dark:bg-muted/40">
      <div className="flex items-center gap-2">
        <img src={stockInfoIcon} alt="" className="size-4" aria-hidden="true" />
        <span className="font-inter text-xs text-foreground">{label}</span>
      </div>
      {!hasOptions ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-auto gap-1 rounded-[18px] border-[#E0E0E0] bg-white px-3 py-1.5 font-plex text-xs font-medium text-[#407BFF] shadow-none hover:bg-white hover:text-[#407BFF] md:text-sm dark:border-border dark:bg-background"
          onClick={onAddStock}
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          Add Stock
        </Button>
      ) : null}
    </div>
  )
}

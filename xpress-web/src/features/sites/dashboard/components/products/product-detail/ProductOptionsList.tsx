import { PackageIcon } from 'lucide-react'
import { formatProductPrice } from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'
import type { ProductDetail } from '../../../lib/product-detail'

type ProductOptionsListProps = {
  product: ProductDetail
}

export const ProductOptionsList = ({ product }: ProductOptionsListProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  if (product.isDigital || !product.hasProductOptions || !product.productOptions?.length) {
    return null
  }

  const outOfStock = (stock: number, inStock: boolean) => !inStock || !stock

  return (
    <div className="space-y-3">
      <p className="font-plex text-[15px] font-medium text-foreground">
        {product.productOptions.length} option(s) available:
      </p>
      <div className="-mx-6 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:mx-0 md:overflow-visible">
        <div className="flex w-max gap-2.5 px-6 md:w-full md:flex-wrap md:px-0">
          {product.productOptions.map((option) => (
            <div
              key={option.slug}
              className="flex min-w-30 shrink-0 flex-col rounded-[10px] border border-[#E0E0E0] bg-[#FAFAFA] px-3.5 pt-3 pb-2 dark:border-border dark:bg-muted/40"
            >
              <span className="mb-1.5 max-w-32.5 truncate font-plex text-sm font-semibold text-foreground sm:text-[15px]">
                {option.title}
              </span>
              <div className="flex items-center">
                <span className="min-w-0 flex-1 font-inter text-sm text-foreground tabular-nums">
                  {formatProductPrice(product.price, currencySymbol)}
                </span>
                <span className="mx-2.5 h-6 w-px shrink-0 bg-[#E0E0E0] dark:bg-border" />
                {outOfStock(option.stock, option.inStock) ? (
                  <span className="font-plex text-xs font-semibold whitespace-nowrap text-[#CB5A5A]">
                    OUT OF STOCK
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-plex text-xs text-foreground">
                    <PackageIcon className="size-3" aria-hidden="true" />
                    {option.stock} available
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

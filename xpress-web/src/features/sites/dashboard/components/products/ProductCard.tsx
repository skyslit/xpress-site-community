import { Link } from 'react-router-dom'
import { EyeIcon, ShoppingBagIcon, ShoppingCartIcon, StarIcon } from 'lucide-react'
import { formatProductPrice } from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { formatCompactMetric } from '../../lib/social/format-compact-metric'
import { isProductOutOfStock } from '@/features/sites/lib/product-stock'
import { getProductThumbnailUrl, type StoreProduct } from '@/features/sites/lib/products'
import { Checkbox } from '@/components/ui/checkbox'
import { selectionToggleProps } from '../../hooks/usePageSelection'
import { cn } from '@/lib/utils'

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

type ProductCardProps = {
  product: StoreProduct
  siteId: string
  href: string
  selected: boolean
  selectionDisabled?: boolean
  onSelect: (modifiers: { shiftKey: boolean; metaKey: boolean }) => void
  onToggleSelect: (shiftKey: boolean) => void
  onOpen: () => void
}

export const ProductCard = ({
  product,
  siteId,
  href,
  selected,
  selectionDisabled = false,
  onSelect,
  onToggleSelect,
  onOpen,
}: ProductCardProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const imageUrl = getProductThumbnailUrl(siteId, product)
  const averageRating = product.rating ?? 0
  const totalReviews = product.reviews ?? 0
  const showRating = totalReviews > 0 || averageRating > 0
  const unavailable = Boolean(product.isDigital) && !product.inStock
  const outOfStock = !product.isDigital && isProductOutOfStock(product)

  return (
    <div className="relative">
      <div className="absolute top-2 left-2 z-10">
        <Checkbox
          checked={selected}
          disabled={selectionDisabled}
          aria-label={`Select ${product.name}`}
          className="size-5 border-white bg-white/90 shadow-sm data-checked:border-primary"
          {...selectionToggleProps(selectionDisabled, onToggleSelect)}
        />
      </div>

      <div
        tabIndex={0}
        onClick={(event) => {
          if (selectionDisabled) return
          onSelect({
            shiftKey: event.shiftKey,
            metaKey: event.metaKey || event.ctrlKey,
          })
        }}
        onDoubleClick={() => {
          if (selectionDisabled) return
          onOpen()
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || selectionDisabled) return
          const target = event.target
          if (target instanceof HTMLElement && target.closest('a, [role=checkbox]')) return
          event.preventDefault()
          onOpen()
        }}
        className={cn(
          'group flex w-full cursor-pointer flex-col overflow-hidden bg-white text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-card',
          selected && 'ring-2 ring-ring',
        )}
      >
        <div className="relative aspect-square overflow-hidden bg-[#E6E6E6]">
          {imageUrl ? (
            <img src={imageUrl} alt="" className="size-full object-cover" />
          ) : (
            <div className="flex size-full items-center justify-center">
              <BagOutlineIcon className="size-8 text-[#8E8E93] sm:size-10" />
            </div>
          )}

          {showRating ? (
            <span
              // Clear of the selection checkbox in the top-left corner.
              className="absolute top-2 left-9 inline-flex items-center gap-0.75 rounded bg-white/92 px-1.5 py-1"
            >
              <StarIcon className="size-2.75 fill-[#FFD700] text-[#FFD700]" aria-hidden="true" />
              <span className="font-plex text-[11px] leading-3.5 font-medium text-black">
                {averageRating.toFixed(1)}
              </span>
            </span>
          ) : null}

          {product.isDigital ? (
            <span className="absolute top-2 right-2 rounded bg-[#2563EB] px-2 py-1 font-plex text-[10px] font-semibold tracking-wide text-white">
              DIGITAL
            </span>
          ) : null}

          {outOfStock ? (
            <span className="absolute top-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#FF3B30] px-1.5 py-0.5 font-plex text-[9px] font-semibold tracking-wide text-white sm:top-3 sm:px-3 sm:py-1 sm:text-[11px]">
              OUT OF STOCK
            </span>
          ) : null}

          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded bg-white/92 px-2 py-1">
            <span className="inline-flex items-center gap-0.5">
              <EyeIcon className="size-2.75 text-[#374151]" aria-hidden="true" />
              <span className="font-inter text-[10px] leading-3 font-medium text-[#374151]">
                {formatCompactMetric(product.totalViews ?? 0)}
              </span>
            </span>
            <span className="inline-flex items-center gap-0.5">
              <ShoppingCartIcon className="size-2.75 text-[#374151]" aria-hidden="true" />
              <span className="font-inter text-[10px] leading-3 font-medium text-[#374151]">
                {formatCompactMetric(product.totalAddedToCart ?? 0)}
              </span>
            </span>
            <span className="inline-flex items-center gap-0.5">
              <ShoppingBagIcon className="size-2.75 text-[#374151]" aria-hidden="true" />
              <span className="font-inter text-[10px] leading-3 font-medium text-[#374151]">
                {formatCompactMetric(product.totalPurchases ?? 0)}
              </span>
            </span>
          </div>
        </div>

        <div className="px-3 pt-3 pb-3">
          <Link
            to={href}
            onClick={(event) => event.stopPropagation()}
            className="mb-0.75 line-clamp-2 font-plex text-[13px] leading-4 font-medium text-black hover:underline sm:text-[15px] sm:leading-5 dark:text-foreground"
          >
            {product.name}
          </Link>
          {unavailable ? (
            <p className="font-plex text-xs leading-4.5 font-semibold tracking-[0.3px] text-[#FF3B30]">
              PRODUCT UNAVAILABLE
            </p>
          ) : (
            <p className="font-inter text-[13px] leading-5 font-normal text-[#6A6A6A] dark:text-muted-foreground">
              {formatProductPrice(product.price, currencySymbol)}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

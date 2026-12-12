import { ChevronRightIcon, ImageIcon, PackageIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getSiteAssetUrl, type StoreCollection } from '@/features/sites/lib/collections'

type StoreProductGroupListCardProps = {
  item: Pick<StoreCollection, 'title' | 'subtitle' | 'bannerImage' | 'productCount'>
  siteId: string
  onClick: () => void
  onManageProducts: () => void
}

export const StoreProductGroupListCard = ({
  item,
  siteId,
  onClick,
  onManageProducts,
}: StoreProductGroupListCardProps) => {
  const bannerUrl = getSiteAssetUrl(siteId, item.bannerImage)

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onClick()
        }
      }}
      className="flex w-full cursor-pointer items-stretch gap-3 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted/80">
        {bannerUrl ? (
          <img src={bannerUrl} alt="" className="size-full object-cover" />
        ) : (
          <ImageIcon className="size-5 text-muted-foreground" aria-hidden="true" />
        )}
      </span>

      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
            {item.subtitle ? (
              <p className="line-clamp-2 text-xs text-muted-foreground">{item.subtitle}</p>
            ) : null}
          </div>
          <ChevronRightIcon
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 rounded-full bg-action/10 px-2 py-0.5 text-xs font-medium text-action">
            <PackageIcon className="size-3" aria-hidden="true" />
            {item.productCount} {item.productCount === 1 ? 'product' : 'products'}
          </span>

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1.5 text-xs"
            onClick={(e) => {
              e.stopPropagation()
              onManageProducts()
            }}
          >
            <PackageIcon className="size-3.5" aria-hidden="true" />
            Products
          </Button>
        </div>
      </div>
    </div>
  )
}

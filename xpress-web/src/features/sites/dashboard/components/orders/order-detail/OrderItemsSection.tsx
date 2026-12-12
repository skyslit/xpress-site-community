import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { cn } from '@/lib/utils'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import {
  getItemLineTotal,
  getItemVariantLabel,
  getOrderItemOfferLabel,
} from '../../../lib/order-detail'
import { formatCurrency } from '../../../lib/store-dashboard.utils'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type OrderItemsSectionProps = {
  order: StoreOrder
  siteId: string
  className?: string
}

export const OrderItemsSection = ({ order, siteId, className }: OrderItemsSectionProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const items = order.items ?? []

  return (
    <section
      className={cn(
        'overflow-hidden rounded-lg border border-border max-lg:rounded-none max-lg:border-0',
        className,
      )}
    >
      <div className="border-b border-border px-4 py-3 max-lg:border-0 max-lg:px-0 max-lg:pb-4 max-lg:pt-5">
        <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
          <span className="max-lg:hidden">Items</span>
          <span className="hidden max-lg:inline">Order Items ({items.length})</span>
        </h3>
      </div>
      <ul className="divide-y divide-border max-lg:divide-dashed max-lg:divide-[#C1C1C1]">
        {items.map((item, index) => {
          const imagePath = item.image
          const variant = getItemVariantLabel(item.extras)
          const customisation =
            typeof item.extras?.customisation === 'string' ? item.extras.customisation : null
          const offerLine = getOrderItemOfferLabel(order, item)
          return (
            <li
              key={`${item.productId ?? index}-${index}`}
              className="flex gap-3 px-4 py-3 max-lg:gap-3 max-lg:px-0 max-lg:py-5"
            >
              {imagePath ? (
                <img
                  src={getSiteAssetUrl(siteId, imagePath)}
                  alt=""
                  className="size-12 rounded-md border border-border object-cover max-lg:size-[60px] max-lg:rounded-lg max-lg:border-0 max-lg:bg-[#F3F4F6]"
                />
              ) : (
                <div className="size-12 rounded-md border border-border bg-muted max-lg:size-[60px] max-lg:rounded-lg max-lg:border-0 max-lg:bg-[#F3F4F6]" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-foreground max-lg:font-inter">{item.name ?? 'Product'}</p>
                    {item.isDigital ? (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-muted-foreground max-lg:rounded-none max-lg:bg-[#2563EB] max-lg:px-2 max-lg:py-[3px] max-lg:text-white">
                        Digital
                      </span>
                    ) : null}
                  </div>
                  <p className="font-inter text-sm font-normal tabular-nums text-foreground max-lg:font-semibold">
                    {currencySymbol}{formatCurrency(getItemLineTotal(item))}
                  </p>
                </div>
                <p className="text-xs text-muted-foreground max-lg:text-[#747474]">Qty: {item.quantity ?? 0}</p>
                {variant ? (
                  <p className="text-xs text-muted-foreground max-lg:text-[#6B7280]">{variant}</p>
                ) : null}
                {customisation ? (
                  <p className="text-xs italic text-[#6B7280]">Customisation: {customisation}</p>
                ) : null}
                {offerLine ? (
                  <p className="text-xs font-medium text-destructive">{offerLine}</p>
                ) : null}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

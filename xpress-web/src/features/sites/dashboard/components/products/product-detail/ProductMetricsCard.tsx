import { useState } from 'react'
import type { LucideIcon } from 'lucide-react'
import { EyeIcon, ShoppingBagIcon, ShoppingCartIcon } from 'lucide-react'
import type { ProductWhoViewedMetric } from '@/features/sites/api/product-analytics.api'
import { formatCompactMetric } from '../../../lib/social/format-compact-metric'
import type { ProductDetail } from '../../../lib/product-detail'
import { ProductMetricDetailDialog } from './ProductMetricDetailDialog'

type MetricCellProps = {
  icon: LucideIcon
  value: string
  caption: string
  onClick: () => void
}

const MetricCell = ({ icon: Icon, value, caption, onClick }: MetricCellProps) => (
  <button
    type="button"
    onClick={onClick}
    className="flex flex-1 cursor-pointer flex-col items-center py-2 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    <Icon className="mb-1.5 size-4 text-muted-foreground" aria-hidden="true" />
    <span className="font-inter text-xs font-semibold tabular-nums text-foreground">{value}</span>
    <span className="mt-0.5 text-[10px] text-muted-foreground">{caption}</span>
  </button>
)

type ProductMetricsCardProps = {
  product: ProductDetail
  siteId: string
}

export const ProductMetricsCard = ({ product, siteId }: ProductMetricsCardProps) => {
  const [activeMetric, setActiveMetric] = useState<ProductWhoViewedMetric | null>(null)

  return (
    <>
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="flex divide-x divide-border">
          <MetricCell
            icon={EyeIcon}
            value={formatCompactMetric(product.totalViews ?? 0)}
            caption="Views"
            onClick={() => setActiveMetric('product-views')}
          />
          <MetricCell
            icon={ShoppingBagIcon}
            value={formatCompactMetric(product.totalAddedToCart ?? 0)}
            caption="Added to cart"
            onClick={() => setActiveMetric('product-add-to-cart')}
          />
          <MetricCell
            icon={ShoppingCartIcon}
            value={formatCompactMetric(product.totalPurchases ?? 0)}
            caption="Purchases"
            onClick={() => setActiveMetric('product-purchase')}
          />
        </div>
      </div>

      <ProductMetricDetailDialog
        open={activeMetric !== null}
        onOpenChange={(open) => {
          if (!open) setActiveMetric(null)
        }}
        siteId={siteId}
        productId={product._id}
        metric={activeMetric}
      />
    </>
  )
}

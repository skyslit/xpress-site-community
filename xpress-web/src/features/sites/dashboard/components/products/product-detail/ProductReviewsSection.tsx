import { useNavigate } from 'react-router-dom'
import { ChevronRightIcon, StarIcon } from 'lucide-react'
import { siteProductReviewsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { SettingsCard } from '../../settings/SettingsCard'
import { getStarBreakdown } from '../../../lib/product-detail'
import type { ProductDetail } from '../../../lib/product-detail'
import { ProductRatingStars } from './ProductRatingStars'

type ProductReviewsSectionProps = {
  product: ProductDetail
  siteSlug: string
  isUnpublished?: boolean
}

export const ProductReviewsSection = ({
  product,
  siteSlug,
  isUnpublished = false,
}: ProductReviewsSectionProps) => {
  const navigate = useNavigate()
  const averageRating = product.rating ?? 0
  const totalReviews = product.reviews ?? 0
  const breakdown = getStarBreakdown(product.customerRatings)
  const maxCount = Math.max(...breakdown.map((b) => b.count), 1)

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-foreground">Customer reviews</h2>
      <SettingsCard divided={false}>
        <div className="space-y-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="text-3xl font-semibold tabular-nums text-foreground">
              {averageRating.toFixed(1)}
            </span>
            <div className="space-y-0.5">
              <ProductRatingStars rating={averageRating} />
              <p className="text-xs text-muted-foreground">
                Based on {totalReviews.toLocaleString('en-IN')} review{totalReviews === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            {breakdown.map((item) => (
              <div key={item.stars} className="flex items-center gap-2 text-xs">
                <span className="w-3 tabular-nums text-muted-foreground">{item.stars}</span>
                <StarIcon className="size-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all"
                    style={{ width: `${(item.count / maxCount) * 100}%` }}
                  />
                </div>
                <span className="w-8 text-right tabular-nums text-muted-foreground">{item.count}</span>
              </div>
            ))}
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full justify-between"
            disabled={isUnpublished}
            onClick={() => navigate(siteProductReviewsPath(siteSlug, product._id))}
          >
            <span className="inline-flex items-center gap-1.5">
              <StarIcon className="size-4" aria-hidden="true" />
              See & manage reviews
            </span>
            <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
          </Button>
          {isUnpublished ? (
            <p className="text-xs text-muted-foreground">Publish this product to manage reviews.</p>
          ) : null}
        </div>
      </SettingsCard>
    </section>
  )
}

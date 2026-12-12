import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { StarIcon } from 'lucide-react'
import { siteProductReviewsPath } from '@/app/router/paths'
import { usePageTitle } from '@/app/router/usePageTitle'
import { ErrorState } from '@/components/common/ErrorState'
import { ListPagination } from '@/components/common/ListPagination'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { cn } from '@/lib/utils'
import { ProductRatingStars } from '../components/products/product-detail/ProductRatingStars'
import { usePendingProductReviews } from '../hooks/useProductReviews'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

export const PendingReviewsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const siteId = site.siteId
  const siteSlug = site.slug ?? ''
  const [page, setPage] = useState(1)

  const { isPending, isError, error, refetch, isFetching, data } =
    usePendingProductReviews(siteId, page)

  usePageTitle(`Pending reviews · ${site.name}`)

  const pagination = data?.pagination
  const reviews = data?.reviews ?? []

  if (isPending) {
    return <ScreenLoader label="Loading pending reviews" />
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load reviews"
        description={productsErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <AppBreadcrumbs
        items={[
          { label: 'Pending reviews' },
        ]}
      />
      <PageHeader
        title="Pending reviews"
        description="Customer reviews awaiting approval."
      />

      {isFetching ? (
        <p className="text-xs text-muted-foreground" aria-live="polite">Updating…</p>
      ) : null}

      {reviews.length === 0 ? (
        <div className="rounded-lg border border-border px-4 py-8 text-center text-sm text-muted-foreground">
          No pending reviews to approve.
        </div>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <article
              key={review._id}
              className="flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-4 shadow-sm sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'flex size-8 shrink-0 items-center justify-center rounded-lg',
                      'bg-amber-500/10 text-amber-600',
                    )}
                  >
                    <StarIcon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {review.productName?.trim() || 'Product review'}
                    </p>
                    <p className="text-xs text-muted-foreground">{review.fullName}</p>
                  </div>
                </div>

                <ProductRatingStars rating={review.rating} size="sm" />

                {review.title ? (
                  <p className="text-sm font-medium text-foreground">{review.title}</p>
                ) : null}
                {review.review ? (
                  <p className="line-clamp-2 text-sm text-muted-foreground">{review.review}</p>
                ) : null}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => navigate(siteProductReviewsPath(siteSlug, review.productId))}
              >
                Manage
              </Button>
            </article>
          ))}
        </div>
      )}

      {pagination && pagination.totalPages > 1 ? (
        <ListPagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          disabled={isFetching}
        />
      ) : null}
    </div>
  )
}

export default PendingReviewsSection

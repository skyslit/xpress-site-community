import { ExternalLinkIcon } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { ErrorState } from '@/components/common/ErrorState'
import type { ProductWhoViewedMetric } from '@/features/sites/api/product-analytics.api'
import { useProductWhoViewed } from '../../../hooks/useProductAnalytics'
import { formatCompactMetric } from '../../../lib/social/format-compact-metric'

const METRIC_LABELS: Record<ProductWhoViewedMetric, string> = {
  'product-views': 'Views',
  'product-add-to-cart': 'Added to cart',
  'product-purchase': 'Purchases',
}

type ProductMetricDetailDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  productId: string
  metric: ProductWhoViewedMetric | null
}

export const ProductMetricDetailDialog = ({
  open,
  onOpenChange,
  siteId,
  productId,
  metric,
}: ProductMetricDetailDialogProps) => {
  const { data, isPending, isError, refetch } = useProductWhoViewed(
    siteId,
    productId,
    metric,
    open,
  )

  const title = metric ? METRIC_LABELS[metric] : 'Analytics'
  const usernames =
    data?.users
      .map((user) => user.instagramUserName?.trim())
      .filter((username): username is string => Boolean(username)) ?? []
  const uniqueUsernames = [...new Set(usernames.map((u) => u.toLowerCase()))].map((key) =>
    usernames.find((u) => u.toLowerCase() === key)!,
  )
  const anonymousCount = Math.max(0, (data?.totalCount ?? 0) - uniqueUsernames.length)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {data ? `${formatCompactMetric(data.totalCount)} total` : 'Loading analytics…'}
          </DialogDescription>
        </DialogHeader>

        {isPending ? <ScreenLoader label="Loading viewers" /> : null}

        {isError ? (
          <ErrorState
            title="Couldn't load analytics"
            description="Try again in a moment."
            onRetry={() => void refetch()}
          />
        ) : null}

        {!isPending && !isError && data ? (
          <div className="space-y-4">
            {uniqueUsernames.length > 0 ? (
              <ul className="space-y-2">
                {uniqueUsernames.map((username) => (
                  <li key={username}>
                    <a
                      href={`https://www.instagram.com/${username.replace(/^@/, '')}/`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-foreground hover:underline"
                    >
                      @{username.replace(/^@/, '')}
                      <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No identified viewers yet.</p>
            )}

            {anonymousCount > 0 ? (
              <p className="text-xs text-muted-foreground">
                Plus {formatCompactMetric(anonymousCount)} anonymous{' '}
                {anonymousCount === 1 ? 'entry' : 'entries'}.
              </p>
            ) : null}
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

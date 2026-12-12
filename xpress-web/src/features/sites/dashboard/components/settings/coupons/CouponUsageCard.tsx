import { Loader2Icon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { formatCurrency } from '../../../lib/store-dashboard.utils'
import {
  usageFraction,
  type StoreCoupon,
  type StoreCouponOrderStats,
} from '@/features/sites/lib/discount-coupons'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type CouponUsageCardProps = {
  coupon: StoreCoupon
  stats: StoreCouponOrderStats | null
  loading?: boolean
}

const MetricTile = ({
  label,
  value,
  loading,
  valueClassName,
}: {
  label: string
  value: string
  loading?: boolean
  valueClassName?: string
}) => (
  <div className="dashboard-metric-tile">
    <p className="font-inter text-xs font-normal text-muted-foreground">{label}</p>
    {loading ? (
      <Loader2Icon className="mt-0.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />
    ) : (
      <p
        className={cn(
          'min-w-0 font-inter text-lg font-semibold tabular-nums text-foreground sm:text-xl',
          valueClassName,
        )}
      >
        {value}
      </p>
    )}
  </div>
)

export const CouponUsageCard = ({ coupon, stats, loading = false }: CouponUsageCardProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const { used, cap } = usageFraction(coupon)
  const progressPct = cap != null && cap > 0 ? Math.min(100, Math.round((used / cap) * 100)) : 0
  const orderCount = stats?.orderCount ?? 0
  const totalSales = stats?.totalSales ?? 0
  const totalDiscount = stats?.totalDiscount ?? 0

  return (
    <div className="space-y-5">
      <section className="space-y-3 rounded-xl border border-border bg-card px-4 py-4 shadow-sm">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-sm font-medium text-foreground">Usage</h3>
          {cap != null ? (
            <p className="font-inter text-sm tabular-nums text-muted-foreground">
              <span className="font-semibold text-foreground">{used}</span>
              <span className="mx-0.5">/</span>
              {cap}
            </p>
          ) : (
            <p className="font-inter text-sm tabular-nums text-muted-foreground">
              <span className="font-semibold text-foreground">{used}</span>{' '}
              redemption{used === 1 ? '' : 's'}
            </p>
          )}
        </div>

        {cap != null ? (
          <div
            className="h-2 overflow-hidden rounded-full bg-muted"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            aria-label={`Coupon usage ${used} of ${cap}`}
          >
            <div
              className="h-full rounded-full bg-success transition-[width]"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No usage cap — available until expiry or archive.
          </p>
        )}
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium text-foreground">Performance</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            From completed orders that used this code
          </p>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 sm:gap-3">
          <MetricTile
            label="Orders"
            value={orderCount.toLocaleString('en-IN')}
            loading={loading}
          />
          <MetricTile
            label="Related sales"
            value={`${currencySymbol}${formatCurrency(totalSales)}`}
            loading={loading}
          />
          <MetricTile
            label="Discount given"
            value={`${currencySymbol}${formatCurrency(totalDiscount)}`}
            loading={loading}
            valueClassName="text-success"
          />
        </div>
      </section>
    </div>
  )
}

import { Loader2Icon } from 'lucide-react'
import type { OrderStatistics, SalesPeriod } from '../../lib/store-dashboard.types'
import { DashboardPeriodPicker } from './DashboardPeriodPicker'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

type SalesMetricsPanelProps = {
  statistics: OrderStatistics
  salesPeriod: SalesPeriod
  customRange: { start: Date; end: Date } | null
  isRefreshing: boolean
  onPeriodChange: (period: SalesPeriod) => void
  onCustomRangeChange: (range: { start: Date; end: Date }) => void
}

const formatSalesAmount = (amount: number) =>
  amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })

export const SalesMetricsPanel = ({
  statistics,
  salesPeriod,
  customRange,
  isRefreshing,
  onPeriodChange,
  onCustomRangeChange,
}: SalesMetricsPanelProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  return (
  <section className="min-w-0">
    <div className="mb-3 flex flex-wrap items-center gap-2 sm:mb-4">
      <h2 className="text-base font-medium text-foreground">Your Sales</h2>
      <DashboardPeriodPicker
        period={salesPeriod}
        customRange={customRange}
        onPeriodChange={onPeriodChange}
        onCustomRangeChange={onCustomRangeChange}
        ariaLabel="Sales period"
      />
    </div>

    <div className="grid grid-cols-2 gap-2 sm:gap-3">
      <div className="dashboard-metric-tile">
        <p className="font-inter text-xs font-normal text-muted-foreground">Orders</p>
        {isRefreshing ? (
          <Loader2Icon className="mt-0.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />
        ) : (
          <p className="font-inter text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
            {statistics.totalOrders.toLocaleString('en-IN')}
          </p>
        )}
      </div>
      <div className="dashboard-metric-tile">
        <p className="font-inter text-xs font-normal text-muted-foreground">Total Sales</p>
        {isRefreshing ? (
          <Loader2Icon className="mt-0.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />
        ) : (
          <p className="min-w-0 font-inter text-lg font-semibold tabular-nums text-foreground sm:text-2xl">
            <span className="font-inter text-xl font-normal text-[#809F2F] sm:text-2xl">{currencySymbol}</span>{' '}
            {formatSalesAmount(statistics.totalValue)}
          </p>
        )}
      </div>
    </div>
  </section>
  )
}

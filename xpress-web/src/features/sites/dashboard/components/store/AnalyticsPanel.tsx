import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { Loader2Icon } from 'lucide-react'
import { siteAnalyticsPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import type { AnalyticsSummary, SalesPeriod } from '../../lib/store-dashboard.types'
import { DashboardPeriodPicker } from './DashboardPeriodPicker'

type AnalyticsPanelProps = {
  analytics: AnalyticsSummary
  siteSlug: string
  period: SalesPeriod
  customRange: { start: Date; end: Date } | null
  isRefreshing: boolean
  onPeriodChange: (period: SalesPeriod) => void
  onCustomRangeChange: (range: { start: Date; end: Date }) => void
}

export const AnalyticsPanel = ({
  analytics,
  siteSlug,
  period,
  customRange,
  isRefreshing,
  onPeriodChange,
  onCustomRangeChange,
}: AnalyticsPanelProps) => {
  const search = new URLSearchParams({ period })
  if (period === 'custom' && customRange) {
    search.set('from', format(customRange.start, 'yyyy-MM-dd'))
    search.set('to', format(customRange.end, 'yyyy-MM-dd'))
  }

  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2 sm:mb-4">
        <h2 className="text-base font-medium text-foreground">Analytics</h2>
        <DashboardPeriodPicker
          period={period}
          customRange={customRange}
          onPeriodChange={onPeriodChange}
          onCustomRangeChange={onCustomRangeChange}
          ariaLabel="Analytics period"
        />
        <Button
          variant="outline"
          size="sm"
          className="ml-auto h-8 rounded-full border-border bg-card px-3.5 font-plex text-xs font-normal shadow-none hover:bg-muted"
          asChild
        >
          <Link to={siteAnalyticsPath(siteSlug, search.toString())}>See More</Link>
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className="dashboard-metric-tile">
          <p className="font-inter text-xs font-normal text-muted-foreground">Visitors</p>
          {isRefreshing ? (
            <Loader2Icon className="mt-0.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />
          ) : (
            <p className="font-inter text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
              {analytics.uniqueSessions.toLocaleString('en-IN')}
            </p>
          )}
        </div>
        <div className="dashboard-metric-tile">
          <p className="font-inter text-xs font-normal text-muted-foreground">Avg. time</p>
          {isRefreshing ? (
            <Loader2Icon className="mt-0.5 size-4 animate-spin text-muted-foreground" aria-hidden="true" />
          ) : (
            <p className="font-inter text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
              {analytics.averageDurationFormatted}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}

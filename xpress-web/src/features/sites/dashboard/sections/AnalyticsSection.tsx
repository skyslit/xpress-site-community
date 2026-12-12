import { useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDashboardPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { apiErrorMessage } from '@/lib/http/errors'
import { DashboardPeriodPicker } from '../components/store/DashboardPeriodPicker'
import { useSiteAnalytics } from '../hooks/useSiteAnalytics'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const formatPageDuration = (seconds: number) => {
  if (seconds < 60) return `${Math.floor(seconds)} sec`
  if (seconds < 3600) {
    const minutes = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${minutes}m ${secs}s`
  }
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return `${hours}h ${minutes}m`
}

export const AnalyticsSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()

  const {
    period,
    customRange,
    setCustomRange,
    onPeriodChange,
    analytics,
    isPending,
    isFetching,
    isError,
    error,
    refetch,
  } = useSiteAnalytics(site.siteId)

  usePageTitle(`Analytics · ${site.name}`)

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <AppBreadcrumbs
        items={[
          { label: 'Dashboard', href: siteDashboardPath(slug) },
          { label: 'Analytics' },
        ]}
      />

      <PageHeader
        title="Analytics"
        description="Track visitors, engagement, and page performance."
        className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
        actions={
          <DashboardPeriodPicker
            period={period}
            customRange={customRange}
            onPeriodChange={onPeriodChange}
            onCustomRangeChange={setCustomRange}
            ariaLabel="Analytics period"
          />
        }
      />

      {isPending ? (
        <ScreenLoader label="Loading analytics" />
      ) : isError ? (
        <ErrorState
          title="Couldn't load analytics"
          description={apiErrorMessage(error, 'Check your connection and try again.')}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          {isFetching ? (
            <p className="text-xs text-muted-foreground" aria-live="polite">
              Updating…
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
            <div className="dashboard-metric-tile">
              <p className="font-inter text-xs font-normal text-muted-foreground">Visitors</p>
              <p className="font-inter text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
                {analytics.uniqueSessions.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="dashboard-metric-tile">
              <p className="font-inter text-xs font-normal text-muted-foreground">Avg. spend time</p>
              <p className="font-inter text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
                {analytics.averageDurationFormatted}
              </p>
            </div>

            <div className="dashboard-metric-tile">
              <p className="font-inter text-xs font-normal text-muted-foreground">Button Clicks</p>
              <p className="font-inter text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
                {analytics.totalButtonClicks.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <section className="rounded-2xl bg-muted/60 px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8">
              <h2 className="font-bricolage text-base font-medium text-foreground">
                Button clicks breakdown
              </h2>
              <p className="font-inter text-sm text-muted-foreground">
                How visitors interacted with buttons on your site
              </p>
            </div>

            <ul className="mt-4 divide-y divide-border/60 border-t border-border/60">
              <li className="flex items-center justify-between gap-4 py-3">
                <span className="font-inter text-sm text-foreground">Social Buttons</span>
                <span className="font-inter text-sm tabular-nums text-muted-foreground">
                  {analytics.buttonClicksBreakdown.social_media_click} clicks
                </span>
              </li>
              <li className="flex items-center justify-between gap-4 py-3">
                <span className="font-inter text-sm text-foreground">Other Buttons</span>
                <span className="font-inter text-sm tabular-nums text-muted-foreground">
                  {analytics.buttonClicksBreakdown.other} clicks
                </span>
              </li>
            </ul>
          </section>

          <section>
            <div className="mb-3 space-y-1">
              <h2 className="font-bricolage text-base font-medium text-foreground">
                Top Visited Pages
              </h2>
              <p className="font-inter text-sm text-muted-foreground">
                See which page is performing best for you
              </p>
            </div>

            <div className="dashboard-dashed-rule mb-3" aria-hidden="true" />

            {analytics.topVisitedPages.length === 0 ? (
              <p className="font-inter text-sm text-muted-foreground">No page data available</p>
            ) : (
              <ul className="space-y-4">
                {analytics.topVisitedPages.map((page, index) => (
                  <li key={`${page.slug}-${index}`} className="flex items-start gap-3">
                    <span className="font-inter text-sm font-medium tabular-nums text-muted-foreground">
                      #{index + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-inter text-sm font-medium text-foreground">
                        {page.title ?? page.slug}
                      </p>
                      <p className="mt-0.5 font-inter text-xs text-muted-foreground">
                        {page.count} visit(s) | Visitors are spending{' '}
                        {formatPageDuration(page.averageDuration)} on avg.
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

export default AnalyticsSection

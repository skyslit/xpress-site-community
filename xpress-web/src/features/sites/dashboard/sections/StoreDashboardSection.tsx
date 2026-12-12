import { useNavigate } from 'react-router-dom'
import { siteDashboardPath, siteOrderDetailPath } from '@/app/router/paths'
import { usePageTitle } from '@/app/router/usePageTitle'
import { ErrorState } from '@/components/common/ErrorState'
import { DomainRenewalAlert } from '@/features/sites/components/domains/DomainRenewalAlert'
import { getGreeting } from '@/lib/date'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useStoreDashboard } from '../hooks/useStoreDashboard'
import { ActionCardStack } from '../components/store/ActionCardStack'
import { ActiveOrdersList } from '../components/store/ActiveOrdersList'
import { AnalyticsPanel } from '../components/store/AnalyticsPanel'
import { DashboardSkeleton } from '../components/store/DashboardSkeleton'
import { SalesMetricsPanel } from '../components/store/SalesMetricsPanel'
import { SetupOnboardingPanel } from '../components/store/SetupOnboardingPanel'
import { CartDisabledBanner } from '../components/store/CartDisabledBanner'
import { SiteLiveBanner } from '../components/store/SiteLiveBanner'

export const StoreDashboardSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const siteSlug = site.slug ?? ''

  const {
    isLoading,
    isError,
    error,
    refetch,
    salesPeriod,
    setSalesPeriod,
    customRange,
    setCustomRange,
    analyticsPeriod,
    setAnalyticsPeriod,
    analyticsCustomRange,
    setAnalyticsCustomRange,
    statistics,
    analytics,
    actionAlerts,
    setupTasks,
    activeOrders,
    shouldShowSetup,
    isSalesRefreshing,
    isAnalyticsRefreshing,
    shareStore,
    navigateToAction,
    handleAddNewSale,
    storeUrl,
    markWebsiteCustomised,
  } = useStoreDashboard(site)

  usePageTitle(site.name)

  if (isLoading) {
    return <DashboardSkeleton />
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load store dashboard"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <header className="space-y-1 pt-10">
        <p className="font-bricolage text-base font-light text-black">
          {shouldShowSetup ? 'Welcome aboard' : `${getGreeting()},`}
        </p>
        <h1 className="font-bricolage text-2xl font-medium tracking-tight text-[#292929] sm:text-3xl dark:text-foreground">
          {shouldShowSetup ? "Let's get your store ready" : "What's Happening In Your Store."}
        </h1>
      </header>

      <DomainRenewalAlert
        siteId={site.siteId}
        returnTo={`${window.location.origin}${siteDashboardPath(siteSlug)}`}
      />

      <CartDisabledBanner />

      {actionAlerts.length > 0 && (
        <>
          <div className="dashboard-dashed-rule" aria-hidden="true" />
          <ActionCardStack alerts={actionAlerts} onAlertClick={navigateToAction} />
        </>
      )}

      {shouldShowSetup && (
        <SetupOnboardingPanel
          tasks={setupTasks}
          siteSlug={siteSlug}
          onShare={shareStore}
          onMarkWebsiteCustomised={markWebsiteCustomised}
        />
      )}

      <div className="dashboard-dashed-rule" aria-hidden="true" />

      <div className="grid gap-6 lg:grid-cols-2 lg:gap-8">
        <SalesMetricsPanel
          statistics={statistics}
          salesPeriod={salesPeriod}
          customRange={customRange}
          isRefreshing={isSalesRefreshing}
          onPeriodChange={setSalesPeriod}
          onCustomRangeChange={setCustomRange}
        />
        <AnalyticsPanel
          analytics={analytics}
          siteSlug={siteSlug}
          period={analyticsPeriod}
          customRange={analyticsCustomRange}
          isRefreshing={isAnalyticsRefreshing}
          onPeriodChange={setAnalyticsPeriod}
          onCustomRangeChange={setAnalyticsCustomRange}
        />
      </div>

      <SiteLiveBanner
        storeUrl={storeUrl}
        onShare={shareStore}
        temporarilyClosed={site.temporarilyClosed}
      />

      <ActiveOrdersList
        orders={activeOrders}
        siteSlug={siteSlug}
        onAddNewSale={handleAddNewSale}
        onOrderClick={(orderId) => navigate(siteOrderDetailPath(siteSlug, orderId))}
      />
    </div>
  )
}

export default StoreDashboardSection

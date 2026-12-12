import { useMemo, useRef, useState } from 'react'
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  siteDashboardPath,
  siteNewOrderPath,
  sitePendingReviewsPath,
} from '@/app/router/paths'
import type { Site } from '@/features/sites/api/sites.api'
import { fetchSiteAnalytics } from '@/features/sites/api/site-analytics.api'
import { fetchAbandonedCarts } from '@/features/sites/api/abandoned-carts.api'
import {
  fetchOrderStatistics,
  fetchOrders,
} from '@/features/sites/api/store-orders.api'
import { fetchStoreSetup, patchStoreSetup } from '@/features/sites/api/store-setup.api'
import type { StoreSetup, StoreSetupFlag } from '@/features/sites/api/store-setup.schemas'
import { getStoreUrl } from '@/features/sites/lib/site-url'
import { queryKeys } from '@/lib/query/keys'
import { toActiveOrders } from '../lib/active-orders'
import { buildActionAlerts } from '../lib/store-action-alerts'
import {
  buildSetupTasks,
  isStoreSetupComplete,
} from '../lib/store-setup'
import type { ActionAlert, SalesPeriod } from '../lib/store-dashboard.types'
import { formatDurationHms, getSalesDateBounds } from '../lib/store-stats-ist-bounds'

export const useStoreDashboard = (site: Site) => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const siteId = site.siteId
  const [salesPeriod, setSalesPeriod] = useState<SalesPeriod>('today')
  const [customRange, setCustomRange] = useState<{ start: Date; end: Date } | null>(null)
  const [analyticsPeriod, setAnalyticsPeriod] = useState<SalesPeriod>('thisMonth')
  const [analyticsCustomRange, setAnalyticsCustomRange] = useState<{
    start: Date
    end: Date
  } | null>(null)
  const storeUrl = getStoreUrl(site)

  const salesBounds = useMemo(
    () => getSalesDateBounds(salesPeriod, customRange),
    [salesPeriod, customRange],
  )
  const salesRangeKey = salesBounds
    ? `${salesBounds.timeRange}:${salesBounds.startIso}:${salesBounds.endIso}`
    : 'custom:pending'

  const analyticsBounds = useMemo(
    () => getSalesDateBounds(analyticsPeriod, analyticsCustomRange),
    [analyticsPeriod, analyticsCustomRange],
  )
  const analyticsRangeKey = analyticsBounds
    ? `${analyticsBounds.startIso}:${analyticsBounds.endIso}:summary`
    : 'custom:pending'

  const storeOrdersQuery = useQuery({
    queryKey: queryKeys.storeOrders.all(siteId),
    queryFn: async () => {
      const data = await fetchOrders(siteId, {
        page: 1,
        limit: 20,
        includeCounts: true,
      })
      if (!data.counts) throw new Error('Order counts missing from response')
      return data
    },
  })

  const statisticsQuery = useQuery({
    queryKey: queryKeys.orderStatistics.list(siteId, salesRangeKey),
    queryFn: () => {
      if (!salesBounds) throw new Error('Sales date range is required')
      return fetchOrderStatistics(siteId, {
        startDate: salesBounds.startIso,
        endDate: salesBounds.endIso,
        timeRange: salesBounds.timeRange,
      })
    },
    enabled: salesBounds != null,
    placeholderData: keepPreviousData,
  })

  const analyticsQuery = useQuery({
    queryKey: queryKeys.siteAnalytics.list(siteId, analyticsRangeKey),
    queryFn: () => {
      if (!analyticsBounds) throw new Error('Analytics date range is required')
      return fetchSiteAnalytics(siteId, {
        startDate: analyticsBounds.startIso,
        endDate: analyticsBounds.endIso,
        summaryOnly: true,
      })
    },
    enabled: analyticsBounds != null,
    placeholderData: keepPreviousData,
  })

  const setupQuery = useQuery({
    queryKey: queryKeys.storeSetup.all(siteId),
    queryFn: () => fetchStoreSetup(siteId),
  })

  const abandonedCartsQuery = useQuery({
    queryKey: queryKeys.abandonedCarts.list(siteId, '', 1, 1),
    queryFn: () => fetchAbandonedCarts(siteId, { page: 1, limit: 1 }),
  })

  const markSetupFlag = async (flag: StoreSetupFlag) => {
    const current = queryClient.getQueryData<StoreSetup>(queryKeys.storeSetup.all(siteId))
    if (current?.[flag]) return

    queryClient.setQueryData<StoreSetup>(queryKeys.storeSetup.all(siteId), (prev) =>
      prev ? { ...prev, [flag]: true } : prev,
    )

    try {
      const storeSetup = await patchStoreSetup(siteId, { [flag]: true })
      queryClient.setQueryData(queryKeys.storeSetup.all(siteId), storeSetup)
    } catch {
      await setupQuery.refetch()
      toast.error('Could not save setup progress.')
    }
  }

  const actionAlerts = buildActionAlerts(
    storeOrdersQuery.data?.counts,
    storeOrdersQuery.data?.pendingReviewsCount ?? 0,
    abandonedCartsQuery.data?.pagination.totalCount ?? 0,
  )

  const activeOrders = toActiveOrders(storeOrdersQuery.data?.orders ?? [])

  const statistics = {
    totalOrders: statisticsQuery.data?.statistics.summary.totalOrders ?? 0,
    totalValue: statisticsQuery.data?.statistics.summary.totalValue ?? 0,
  }

  const analytics = {
    uniqueSessions: analyticsQuery.data?.uniqueSessions ?? 0,
    averageDurationFormatted: formatDurationHms(
      analyticsQuery.data?.averageDurationInSeconds ?? 0,
    ),
  }

  const setupTasks = setupQuery.data ? buildSetupTasks(setupQuery.data) : []
  const hasOrders = (storeOrdersQuery.data?.counts?.all ?? 0) > 0
  const shouldShowSetup =
    setupQuery.data != null && !isStoreSetupComplete(setupQuery.data) && !hasOrders

  const isInitialLoading =
    storeOrdersQuery.isPending ||
    setupQuery.isPending ||
    (salesBounds != null && statisticsQuery.isPending && !statisticsQuery.data) ||
    (analyticsBounds != null && analyticsQuery.isPending && !analyticsQuery.data)

  const hasLoadedDashboard = useRef(false)
  if (!isInitialLoading) hasLoadedDashboard.current = true
  const isLoading = isInitialLoading && !hasLoadedDashboard.current

  // Setup is required for the page; order widgets degrade if orders APIs fail.
  const isError = setupQuery.isError
  const error = setupQuery.error

  const refetch = () =>
    Promise.all([
      storeOrdersQuery.refetch(),
      setupQuery.refetch(),
      statisticsQuery.refetch(),
      analyticsQuery.refetch(),
      abandonedCartsQuery.refetch(),
    ])

  const onSalesPeriodChange = (period: SalesPeriod) => {
    if (period !== 'custom') setCustomRange(null)
    setSalesPeriod(period)
  }

  const onAnalyticsPeriodChange = (period: SalesPeriod) => {
    if (period !== 'custom') setAnalyticsCustomRange(null)
    setAnalyticsPeriod(period)
  }

  const shareStore = async () => {
    if (!storeUrl) {
      toast.error('Store URL is not available yet.')
      return
    }

    const shareData = { title: site.name, text: `Check out ${site.name}`, url: storeUrl }

    try {
      if (typeof navigator.share === 'function') {
        await navigator.share(shareData)
        void markSetupFlag('shared')
        return
      }
      await navigator.clipboard.writeText(storeUrl)
      void markSetupFlag('shared')
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      toast.error('Could not share store link.')
    }
  }

  const markWebsiteCustomised = () => {
    void markSetupFlag('websiteCustomized')
  }

  return {
    isLoading,
    isError,
    error,
    refetch,
    salesPeriod,
    setSalesPeriod: onSalesPeriodChange,
    customRange,
    setCustomRange,
    analyticsPeriod,
    setAnalyticsPeriod: onAnalyticsPeriodChange,
    analyticsCustomRange,
    setAnalyticsCustomRange,
    statistics,
    analytics,
    actionAlerts,
    setupTasks,
    activeOrders,
    shouldShowSetup,
    isSalesRefreshing: statisticsQuery.isFetching && !isLoading,
    isAnalyticsRefreshing: analyticsQuery.isFetching && !isLoading,
    shareStore,
    markWebsiteCustomised,
    navigateToAction: (alert: ActionAlert) => {
      if (!site.slug) return
      if (alert.type === 'reviews') {
        navigate(sitePendingReviewsPath(site.slug))
        return
      }
      if (alert.type === 'abandoned_carts') {
        navigate(siteDashboardPath(site.slug, 'abandoned-carts'))
        return
      }
      navigate(`${siteDashboardPath(site.slug, 'orders')}?filter=${alert.filter}`)
    },
    handleAddNewSale: () => {
      if (site.slug) navigate(siteNewOrderPath(site.slug))
    },
    storeUrl,
  }
}

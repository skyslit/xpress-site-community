import { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { isValid, parse } from 'date-fns'
import { useSearchParams } from 'react-router-dom'
import { fetchSiteAnalytics } from '@/features/sites/api/site-analytics.api'
import { queryKeys } from '@/lib/query/keys'
import type { SalesPeriod } from '../lib/store-dashboard.types'
import { formatDurationHms, getSalesDateBounds } from '../lib/store-stats-ist-bounds'

const isSalesPeriod = (value: string): value is SalesPeriod =>
  value === 'today' ||
  value === 'last7days' ||
  value === 'last30days' ||
  value === 'thisMonth' ||
  value === 'custom'

type PeriodState = {
  period: SalesPeriod
  customRange: { start: Date; end: Date } | null
}

const parsePeriodFromSearch = (searchParams: URLSearchParams): PeriodState => {
  const raw = searchParams.get('period')
  const period = raw && isSalesPeriod(raw) ? raw : 'thisMonth'
  if (period !== 'custom') return { period, customRange: null }

  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const start = from ? parse(from, 'yyyy-MM-dd', new Date()) : null
  const end = to ? parse(to, 'yyyy-MM-dd', new Date()) : null
  if (!start || !end || !isValid(start) || !isValid(end)) {
    return { period: 'thisMonth', customRange: null }
  }
  return { period: 'custom', customRange: { start, end } }
}

const countClicksByEvent = (
  buttonClicks: Array<{ payload?: { event?: string } }>,
  eventName: string,
) =>
  buttonClicks.reduce(
    (count, click) => (click.payload?.event === eventName ? count + 1 : count),
    0,
  )

/** Ecommerce UI shows Social + Other only. Call / directions / AI are non-store CTAs
 *  (same as Expo ecommerce): exclude them from Other so they don't inflate that bucket. */
const ecommerceClickBreakdown = (
  buttonClicks: Array<{ payload?: { event?: string } }>,
  totalButtonClicks: number,
) => {
  const social = countClicksByEvent(buttonClicks, 'social_media_click')
  const nonStoreTracked =
    countClicksByEvent(buttonClicks, 'call') +
    countClicksByEvent(buttonClicks, 'get_directions') +
    countClicksByEvent(buttonClicks, 'ask_ai')

  return {
    social_media_click: social,
    other: Math.max(0, totalButtonClicks - social - nonStoreTracked),
  }
}

export const useSiteAnalytics = (siteId: string) => {
  const [searchParams] = useSearchParams()
  const [periodState, setPeriodState] = useState<PeriodState>(() =>
    parsePeriodFromSearch(searchParams),
  )
  const { period, customRange } = periodState

  const bounds = useMemo(
    () => getSalesDateBounds(period, customRange),
    [period, customRange],
  )

  const query = useQuery({
    queryKey: queryKeys.siteAnalytics.list(
      siteId,
      bounds ? `${bounds.startIso}:${bounds.endIso}:full` : 'custom:pending',
    ),
    queryFn: () =>
      fetchSiteAnalytics(siteId, {
        startDate: bounds!.startIso,
        endDate: bounds!.endIso,
      }),
    enabled: bounds != null,
    placeholderData: keepPreviousData,
  })

  const data = query.data
  const totalButtonClicks = data?.totalButtonClicks ?? 0
  const buttonClicksBreakdown = ecommerceClickBreakdown(
    data?.buttonClicks ?? [],
    totalButtonClicks,
  )

  return {
    period,
    customRange,
    setCustomRange: (range: { start: Date; end: Date }) => {
      setPeriodState({ period: 'custom', customRange: range })
    },
    onPeriodChange: (next: SalesPeriod) => {
      setPeriodState((prev) => ({
        period: next,
        customRange: next === 'custom' ? prev.customRange : null,
      }))
    },
    analytics: {
      uniqueSessions: data?.uniqueSessions ?? 0,
      averageDurationFormatted: formatDurationHms(data?.averageDurationInSeconds ?? 0),
      totalButtonClicks,
      buttonClicksBreakdown,
      topVisitedPages: data?.topVisitedPages ?? [],
    },
    isPending: query.isPending,
    isFetching: query.isFetching,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

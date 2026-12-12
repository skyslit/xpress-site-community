import { useMemo } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { ScrollTextIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ListPagination } from '@/components/common/ListPagination'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import type { AuditLogQuery } from '@/features/sites/api/audit-logs.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useAuditLogFilters, useAuditLogs } from '../../hooks/useAuditLogs'
import {
  AuditLogFilters,
  RETENTION_DAYS,
  type AuditDatePreset,
  type AuditLogFilterState,
} from '../../components/settings/audit-logs/AuditLogFilters'
import { AuditLogsTable } from '../../components/settings/audit-logs/AuditLogsTable'

const PAGE_SIZE = 25
const PRESETS: AuditDatePreset[] = ['all', '24h', '7d', '30d', 'custom']
const FILTER_KEYS = ['from', 'to', 'resourceType', 'resourceId', 'action', 'actorId'] as const

/** Filters live in the URL, so a filtered view can be shared or reloaded. */
const readFilters = (params: URLSearchParams): AuditLogFilterState => {
  const range = params.get('range') as AuditDatePreset | null
  const state: AuditLogFilterState = { range: range && PRESETS.includes(range) ? range : 'all' }
  for (const key of FILTER_KEYS) {
    const value = params.get(key)
    if (value) state[key] = value
  }
  return state
}

const AuditLogsSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const [searchParams, setSearchParams] = useSearchParams()

  usePageTitle(`Audit Logs · ${site.name}`)

  const filters = useMemo(() => readFilters(searchParams), [searchParams])
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  const query = useMemo<AuditLogQuery>(() => {
    const { from, to, resourceType, resourceId, action, actorId } = filters
    return { page, limit: PAGE_SIZE, from, to, resourceType, resourceId, action, actorId }
  }, [filters, page])

  const logs = useAuditLogs(siteId, query)
  const filterOptions = useAuditLogFilters(siteId)

  const updateParams = (next: AuditLogFilterState, nextPage = 1) => {
    const params = new URLSearchParams()
    if (next.range !== 'all') params.set('range', next.range)
    for (const key of FILTER_KEYS) {
      const value = next[key]
      if (value) params.set(key, value)
    }
    if (nextPage > 1) params.set('page', String(nextPage))
    setSearchParams(params, { replace: true })
  }

  const isFiltered = filters.range !== 'all' || FILTER_KEYS.some((key) => filters[key])

  let content
  if (logs.isPending) {
    content = <ScreenLoader label="Loading audit logs" />
  } else if (logs.isError || !logs.data) {
    content = (
      <ErrorState
        title="Couldn't load audit logs"
        description={apiErrorMessage(logs.error, 'Failed to load audit logs.')}
        onRetry={() => void logs.refetch()}
      />
    )
  } else if (logs.data.logs.length === 0) {
    content = (
      <EmptyState
        icon={ScrollTextIcon}
        className="bg-white dark:bg-card"
        title={isFiltered ? 'No changes match these filters' : 'No changes recorded yet'}
        description={
          isFiltered
            ? 'Try a wider date range or clear the filters.'
            : 'Changes made in the dashboard, the app, or with API keys will appear here.'
        }
      />
    )
  } else {
    content = (
      <div className="space-y-4">
        <AuditLogsTable
          logs={logs.data.logs}
          showHistory={!filters.resourceId}
          onShowHistory={(log) =>
            updateParams({ ...filters, resourceType: log.resourceType, resourceId: log.resourceId ?? undefined })
          }
        />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            {logs.data.pagination.totalCount.toLocaleString()}{' '}
            {logs.data.pagination.totalCount === 1 ? 'change' : 'changes'}
          </p>
          <ListPagination
            className="mx-0 w-auto"
            currentPage={page}
            totalPages={logs.data.pagination.totalPages}
            hasNextPage={logs.data.pagination.hasNextPage}
            disabled={logs.isFetching}
            onPageChange={(nextPage) => updateParams(filters, nextPage)}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 pb-10 max-md:space-y-4">
        <AppBreadcrumbs items={[{ label: 'Settings', href: siteSettingsPath(slug) }, { label: 'Audit Logs' }]} />
        <div className="min-w-0 space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Audit Logs</h1>
          <p className="text-sm text-black max-lg:hidden dark:text-foreground">
            See who changed what in this site, and when: in the dashboard, the app, or through API keys.
            Changes are kept for {RETENTION_DAYS} days.
          </p>
        </div>

        <AuditLogFilters value={filters} options={filterOptions.data} onChange={(next) => updateParams(next)} />

        {content}
      </div>
    </div>
  )
}

export default AuditLogsSection

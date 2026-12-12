import { useMemo } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useGoogleMerchantSyncLogs,
  useMetaSyncLogs,
} from '../../hooks/useSiteIntegrations'
import { SyncLogCard } from '../../components/settings/integrations/SyncLogCard'
import {
  INTEGRATION_META,
  mapApiSyncLog,
} from '@/features/sites/lib/site-integrations'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const IntegrationSyncLogsSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const location = useLocation()

  const isMeta = location.pathname.endsWith('/meta-cm/sync-logs')
  const isGmc = location.pathname.endsWith('/gmc/sync-logs')
  const integrationKey = isMeta ? 'meta-cm' : isGmc ? 'gmc' : null
  const meta = integrationKey ? INTEGRATION_META[integrationKey] : null

  const metaLogs = useMetaSyncLogs(isMeta ? site.siteId : undefined)
  const gmcLogs = useGoogleMerchantSyncLogs(isGmc ? site.siteId : undefined)

  const query = isMeta ? metaLogs : gmcLogs
  const logs = useMemo(() => {
    if (!integrationKey || !query.data) return []
    return query.data.map((log) => mapApiSyncLog(log, integrationKey))
  }, [query.data, integrationKey])

  usePageTitle(
    meta
      ? `Sync Logs · ${meta.title} · ${site.name}`
      : `Sync Logs · ${site.name}`,
  )

  if (!integrationKey || !meta) {
    return (
      <ErrorState
        title="Sync logs not found"
        description="Open sync logs from Meta Commerce Manager or Google Merchant Center."
      />
    )
  }

  if (query.isPending) {
    return <ScreenLoader label="Loading sync logs" />
  }

  if (query.isError) {
    return (
      <ErrorState
        title="Couldn't load sync logs"
        description="Check your connection and try again."
        onRetry={() => void query.refetch()}
      />
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            {
              label: 'Browse Integrations',
              href: siteSettingsPath(slug, 'integrations'),
            },
            {
              label: meta.title,
              href: siteSettingsPath(slug, `integrations/${integrationKey}`),
            },
            { label: 'Sync Logs' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Sync Logs
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              {`Recent catalog sync activity for ${meta.title}.`}
            </p>
          </div>
        </div>
        {logs.length === 0 ? (
          <EmptyState
            title="No sync activity yet"
            description="Logs will appear here after you start syncing products."
          />
        ) : (
          <div className="space-y-3">
            {logs.map((log) => (
              <SyncLogCard key={log.id} log={log} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default IntegrationSyncLogsSection

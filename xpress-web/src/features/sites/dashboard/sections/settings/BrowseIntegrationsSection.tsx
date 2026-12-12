import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { SearchIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useIntegrationStatuses } from '../../hooks/useSiteIntegrations'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { IntegrationBrowseRow } from '../../components/settings/integrations/IntegrationBrowseRow'
import {
  CUSTOM_SCRIPT_BROWSE_ITEMS,
  INTEGRATION_META,
  SITE_INTEGRATION_KEYS,
} from '@/features/sites/lib/site-integrations'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const BrowseIntegrationsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const {
    data: statuses,
    isPending,
    isError,
    error,
    refetch,
  } = useIntegrationStatuses(site.siteId)
  const [searchQuery, setSearchQuery] = useState('')

  usePageTitle(`Browse Integrations · ${site.name}`)

  const filteredIntegrations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return SITE_INTEGRATION_KEYS.map((key) => INTEGRATION_META[key]).filter(
      (item) => {
        if (!q) return true
        return (
          item.title.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.key.toLowerCase().includes(q)
        )
      },
    )
  }, [searchQuery])

  const filteredScripts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return CUSTOM_SCRIPT_BROWSE_ITEMS.filter((item) => {
      if (!q) return true
      return (
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.placement.toLowerCase().includes(q)
      )
    })
  }, [searchQuery])

  const hasResults =
    filteredIntegrations.length > 0 || filteredScripts.length > 0

  if (isPending) {
    return <ScreenLoader label="Loading integrations" />
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load integrations"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Browse Integrations' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Browse Integrations
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Connect ads, analytics, and marketing tools to your site.
            </p>
          </div>
        </div>
        <div className="relative">
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search integrations…"
            className="pl-9"
            aria-label="Search integrations"
          />
        </div>

        {!hasResults ? (
          <EmptyState
            title="No integrations found"
            description="Try a different search term."
          />
        ) : (
          <>
            {filteredIntegrations.length > 0 ? (
              <SettingsCard title="Ads & Marketing">
                {filteredIntegrations.map((item) => (
                  <IntegrationBrowseRow
                    key={item.key}
                    icon={
                      <img
                        src={item.icon}
                        alt=""
                        className="size-5"
                        aria-hidden="true"
                      />
                    }
                    label={item.title}
                    description={item.description}
                    isConnected={Boolean(statuses?.[item.key])}
                    onClick={() =>
                      navigate(
                        siteSettingsPath(slug, `integrations/${item.key}`),
                      )
                    }
                  />
                ))}
              </SettingsCard>
            ) : null}

            {filteredScripts.length > 0 ? (
              <SettingsCard title="Custom scripts">
                {filteredScripts.map((item) => {
                  const Icon = item.icon
                  return (
                    <IntegrationBrowseRow
                      key={item.id}
                      icon={
                        <Icon
                          className="size-5 text-integration-meta"
                          aria-hidden="true"
                        />
                      }
                      label={item.label}
                      description={item.description}
                      actionLabel="Edit"
                      onClick={() =>
                        navigate(
                          siteSettingsPath(
                            slug,
                            `integrations/custom-script/${item.placement}`,
                          ),
                        )
                      }
                    />
                  )
                })}
              </SettingsCard>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

export default BrowseIntegrationsSection

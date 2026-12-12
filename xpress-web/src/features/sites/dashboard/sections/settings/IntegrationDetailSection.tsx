import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { InfoIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { deepEqual } from '@/lib/deep-equal'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  getGoogleMerchantConnectUrl,
  getMetaCatalogConnectUrl,
} from '@/lib/get-oauth-connect-url'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useDisconnectIntegration,
  useGoogleMerchantIntegration,
  useGoogleMerchants,
  useIdIntegration,
  useMetaBusinesses,
  useMetaCatalogs,
  useMetaCommerceIntegration,
  usePutGoogleMerchantSync,
  usePutIdIntegration,
  usePutMetaCommerceSync,
} from '../../hooks/useSiteIntegrations'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { IntegrationAccountStatusCard } from '../../components/settings/integrations/IntegrationAccountStatusCard'
import { IntegrationActionsBar } from '../../components/settings/integrations/IntegrationActionsBar'
import { IntegrationFieldRow } from '../../components/settings/integrations/IntegrationFieldRow'
import { IntegrationIdentityCard } from '../../components/settings/integrations/IntegrationIdentityCard'
import { IntegrationOAuthConnectCard } from '../../components/settings/integrations/IntegrationOAuthConnectCard'
import { IntegrationSelectRow } from '../../components/settings/integrations/IntegrationSelectRow'
import {
  IntegrationOauthConnectedLayout,
  IntegrationSyncActions,
} from '../../components/settings/integrations/IntegrationSyncActions'
import {
  buildIdPutBody,
  canConnectIdIntegration,
  emptyIdDraft,
  INTEGRATION_META,
  isSiteIntegrationKey,
  type IdIntegrationDraft,
} from '@/features/sites/lib/site-integrations'
import type { IntegrationChoice } from '@/features/sites/api/site-integrations.schemas'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const IntegrationDetailSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { slug = '', integrationKey: keyParam } = useParams<{
    slug: string
    integrationKey: string
  }>()

  const key = isSiteIntegrationKey(keyParam) ? keyParam : null
  const meta = key ? INTEGRATION_META[key] : null
  const siteId = site.siteId
  const hookKey = key ?? 'ga'

  const idQuery = useIdIntegration(siteId, hookKey)
  const metaQuery = useMetaCommerceIntegration(siteId, key === 'meta-cm')
  const gmcQuery = useGoogleMerchantIntegration(siteId, key === 'gmc')

  const putId = usePutIdIntegration(siteId, hookKey)
  const putMeta = usePutMetaCommerceSync(siteId)
  const putGmc = usePutGoogleMerchantSync(siteId)
  const disconnect = useDisconnectIntegration(siteId, hookKey)

  const [draft, setDraft] = useState<IdIntegrationDraft>(() =>
    emptyIdDraft(hookKey),
  )
  const [savedDraft, setSavedDraft] = useState<IdIntegrationDraft>(() =>
    emptyIdDraft(hookKey),
  )
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)

  const [selectedBusiness, setSelectedBusiness] =
    useState<IntegrationChoice | null>(null)
  const [selectedCatalog, setSelectedCatalog] =
    useState<IntegrationChoice | null>(null)
  const [selectedMerchant, setSelectedMerchant] =
    useState<IntegrationChoice | null>(null)

  const metaConnected = Boolean(metaQuery.data?.isMetaAccountConnected)
  const gmcAccountConnected = Boolean(gmcQuery.data?.isGoogleAccountConnected)

  const businessesQuery = useMetaBusinesses(
    siteId,
    key === 'meta-cm' && metaConnected,
  )
  const catalogsQuery = useMetaCatalogs(
    siteId,
    selectedBusiness?.id,
    key === 'meta-cm' && metaConnected && Boolean(selectedBusiness?.id),
  )
  const merchantsQuery = useGoogleMerchants(
    siteId,
    key === 'gmc' && gmcAccountConnected,
  )

  usePageTitle(
    meta ? `${meta.title} · ${site.name}` : `Integration · ${site.name}`,
  )

  const metaRefetch = metaQuery.refetch
  const gmcRefetch = gmcQuery.refetch

  useEffect(() => {
    if (searchParams.get('oauth') !== '1' || !key) return
    toast.success(
      key === 'meta-cm' ? 'Meta account connected' : 'Google account connected',
    )
    const next = new URLSearchParams(searchParams)
    next.delete('oauth')
    setSearchParams(next, { replace: true })
    if (key === 'meta-cm') void metaRefetch()
    if (key === 'gmc') void gmcRefetch()
  }, [searchParams, key, setSearchParams, metaRefetch, gmcRefetch])

  useEffect(() => {
    if (!key || meta?.kind !== 'id' || !idQuery.data) {
      if (key && meta?.kind === 'id' && idQuery.data === null) {
        const empty = emptyIdDraft(key)
        setDraft(empty)
        setSavedDraft(empty)
      }
      return
    }
    const next = emptyIdDraft(key)
    const data = idQuery.data
    if (key === 'ga') next.measurementId = data.measurementId || ''
    if (key === 'ms-cr') next.projectId = data.projectId || ''
    if (key === 'gtm') next.containerId = data.containerId || ''
    if (key === 'meta') next.pixelId = data.pixelId || ''
    if (key === 'gsc') next.verificationToken = ''
    if (key === 'tawk') {
      next.propertyId = data.propertyId || ''
      next.widgetId = data.widgetId || ''
    }
    setDraft(next)
    setSavedDraft(next)
  }, [idQuery.data, key, meta?.kind])

  useEffect(() => {
    if (!metaQuery.data) {
      setSelectedBusiness(null)
      setSelectedCatalog(null)
      return
    }
    setSelectedBusiness(
      metaQuery.data.selectedBusinessId
        ? {
            id: metaQuery.data.selectedBusinessId,
            name:
              metaQuery.data.selectedBusinessName ||
              metaQuery.data.selectedBusinessId,
          }
        : null,
    )
    setSelectedCatalog(
      metaQuery.data.selectedCatalogId
        ? {
            id: metaQuery.data.selectedCatalogId,
            name:
              metaQuery.data.selectedCatalogName ||
              metaQuery.data.selectedCatalogId,
          }
        : null,
    )
  }, [metaQuery.data])

  useEffect(() => {
    if (!gmcQuery.data?.selectedMerchantId) {
      setSelectedMerchant(null)
      return
    }
    setSelectedMerchant({
      id: gmcQuery.data.selectedMerchantId,
      name:
        gmcQuery.data.selectedMerchantName || gmcQuery.data.selectedMerchantId,
    })
  }, [gmcQuery.data])

  const connected = useMemo(() => {
    if (!key || !meta) return false
    if (meta.kind === 'id') return Boolean(idQuery.data?.isConnected)
    if (key === 'meta-cm') return metaConnected
    return gmcAccountConnected
  }, [key, meta, idQuery.data, metaConnected, gmcAccountConnected])

  const syncStatus =
    key === 'meta-cm'
      ? metaQuery.data?.syncStatus === 'active'
        ? 'active'
        : 'inactive'
      : key === 'gmc'
        ? gmcQuery.data?.syncStatus === 'active'
          ? 'active'
          : 'inactive'
        : null

  const isDirty = !deepEqual(draft, savedDraft)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)

  if (!key || !meta) {
    return (
      <ErrorState
        title="Integration not found"
        description="This integration does not exist."
      />
    )
  }

  const loading =
    meta.kind === 'id'
      ? idQuery.isPending
      : key === 'meta-cm'
        ? metaQuery.isPending
        : gmcQuery.isPending

  const error =
    meta.kind === 'id'
      ? idQuery.isError
      : key === 'meta-cm'
        ? metaQuery.isError
        : gmcQuery.isError

  const refetch =
    meta.kind === 'id'
      ? idQuery.refetch
      : key === 'meta-cm'
        ? metaQuery.refetch
        : gmcQuery.refetch

  if (loading) {
    return <ScreenLoader label={`Loading ${meta.title}`} />
  }

  if (error) {
    return (
      <ErrorState
        title={`Couldn't load ${meta.title}`}
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  const breadcrumbs = [
    { label: 'Settings', href: siteSettingsPath(slug) },
    {
      label: 'Browse Integrations',
      href: siteSettingsPath(slug, 'integrations'),
    },
    { label: meta.title },
  ]

  const canSave =
    meta.kind === 'id' &&
    canConnectIdIntegration(key, draft, connected) &&
    (connected ? isDirty : true)

  const handleSaveId = async () => {
    const body = buildIdPutBody(key, draft)
    if (!body) return
    try {
      await putId.mutateAsync(body)
      setSavedDraft({ ...draft })
      toast.success(connected ? 'Saved' : 'Connected')
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save integration'))
    }
  }

  const handleDisconnect = async () => {
    try {
      await disconnect.mutateAsync()
      setConfirmDisconnect(false)
      toast.success('Disconnected')
      if (meta.kind === 'id') {
        const empty = emptyIdDraft(key)
        setDraft(empty)
        setSavedDraft(empty)
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to disconnect'))
    }
  }

  const startOauth = (provider: 'meta' | 'google') => {
    const returnUrl = `${window.location.origin}${siteSettingsPath(slug, `integrations/${key}`)}?oauth=1`
    const url =
      provider === 'meta'
        ? getMetaCatalogConnectUrl(siteId, returnUrl)
        : getGoogleMerchantConnectUrl(siteId, returnUrl)
    window.location.assign(url)
  }

  const renderIdForm = () => (
    <SettingsCard divided>
      {meta.fields.map((field) => (
        <IntegrationFieldRow
          key={field.id}
          field={field}
          value={draft[field.id] ?? ''}
          isConnected={connected}
          onChange={(value) =>
            setDraft((prev) => ({ ...prev, [field.id]: value }))
          }
        />
      ))}
      {key === 'gsc' && connected ? (
        <div className="flex items-start gap-2 bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
          <InfoIcon
            className="mt-0.5 size-3.5 shrink-0 text-action"
            aria-hidden="true"
          />
          <p>
            Token saved. Complete verification in Google Search Console for your
            published site URL. Leave the field blank to keep the existing
            token.
          </p>
        </div>
      ) : null}
      <IntegrationActionsBar
        primaryLabel={connected ? 'Save' : 'Connect'}
        primaryDisabled={!canSave || putId.isPending}
        onPrimary={() => void handleSaveId()}
        showDisconnect={connected}
        disconnectDisabled={disconnect.isPending}
        onDisconnect={() => setConfirmDisconnect(true)}
      />
    </SettingsCard>
  )

  const renderMetaCm = () => {
    if (!metaConnected) {
      return (
        <SettingsCard divided={false}>
          <IntegrationOAuthConnectCard
            provider="meta"
            title={meta.oauthLabel!}
            helper={meta.oauthHelper!}
            onConnect={() => startOauth('meta')}
          />
        </SettingsCard>
      )
    }

    const status = syncStatus === 'active' ? 'active' : 'inactive'
    const picksReady = Boolean(selectedBusiness && selectedCatalog)
    const accountLabel = [metaQuery.data?.name, metaQuery.data?.email]
      .filter(Boolean)
      .join(' · ')

    return (
      <IntegrationOauthConnectedLayout
        status={
          <IntegrationAccountStatusCard
            accountTitle="Meta account"
            accountSubtitle={accountLabel || undefined}
            syncStatus={status}
          />
        }
        selectors={
          <div>
            <IntegrationSelectRow
              label="Business portfolio"
              helper="Choose the Meta business portfolio for this site."
              placeholder="Select business portfolio"
              value={selectedBusiness}
              options={businessesQuery.data ?? []}
              disabled={status === 'active' || businessesQuery.isPending}
              onChange={(choice) => {
                setSelectedBusiness(choice)
                setSelectedCatalog(null)
              }}
            />
            {selectedBusiness ? (
              <div className="border-t border-border">
                <IntegrationSelectRow
                  label="Product catalogue"
                  helper="Choose the product catalogue to sync."
                  placeholder="Select product catalogue"
                  value={selectedCatalog}
                  options={catalogsQuery.data ?? []}
                  disabled={status === 'active' || catalogsQuery.isPending}
                  onChange={setSelectedCatalog}
                />
              </div>
            ) : null}
          </div>
        }
        syncActions={
          picksReady ? (
            <IntegrationSyncActions
              syncStatus={status}
              onStartSync={() => {
                void (async () => {
                  try {
                    await putMeta.mutateAsync({
                      syncStatus: 'active',
                      selectedBusinessId: selectedBusiness!.id,
                      selectedBusinessName: selectedBusiness!.name,
                      selectedCatalogId: selectedCatalog!.id,
                      selectedCatalogName: selectedCatalog!.name,
                    })
                    toast.success('Sync started')
                  } catch (err) {
                    toast.error(apiErrorMessage(err, 'Failed to start sync'))
                  }
                })()
              }}
              onPauseSync={() => {
                void (async () => {
                  try {
                    await putMeta.mutateAsync({
                      syncStatus: 'inactive',
                      selectedBusinessId: selectedBusiness?.id,
                      selectedBusinessName: selectedBusiness?.name,
                      selectedCatalogId: selectedCatalog?.id,
                      selectedCatalogName: selectedCatalog?.name,
                    })
                    toast.success('Sync paused')
                  } catch (err) {
                    toast.error(apiErrorMessage(err, 'Failed to pause sync'))
                  }
                })()
              }}
              onViewLogs={() =>
                navigate(
                  siteSettingsPath(slug, 'integrations/meta-cm/sync-logs'),
                )
              }
            />
          ) : undefined
        }
        footer={
          <IntegrationActionsBar
            showDisconnect
            disconnectDisabled={disconnect.isPending}
            onDisconnect={() => setConfirmDisconnect(true)}
          />
        }
      />
    )
  }

  const renderGmc = () => {
    if (!gmcAccountConnected) {
      return (
        <SettingsCard divided={false}>
          <IntegrationOAuthConnectCard
            provider="google"
            title={meta.oauthLabel!}
            helper={meta.oauthHelper!}
            onConnect={() => startOauth('google')}
          />
        </SettingsCard>
      )
    }

    const status = syncStatus === 'active' ? 'active' : 'inactive'
    const accountLabel = [gmcQuery.data?.name, gmcQuery.data?.email]
      .filter(Boolean)
      .join(' · ')

    return (
      <IntegrationOauthConnectedLayout
        status={
          <IntegrationAccountStatusCard
            accountTitle="Google account"
            accountSubtitle={accountLabel || undefined}
            syncStatus={status}
          />
        }
        selectors={
          <IntegrationSelectRow
            label="Merchant Center account"
            helper="Choose the Merchant Center account (catalogue) to sync products to."
            placeholder="Select merchant account"
            value={selectedMerchant}
            options={merchantsQuery.data ?? []}
            disabled={status === 'active' || merchantsQuery.isPending}
            onChange={setSelectedMerchant}
          />
        }
        syncActions={
          selectedMerchant ? (
            <IntegrationSyncActions
              syncStatus={status}
              onStartSync={() => {
                void (async () => {
                  try {
                    await putGmc.mutateAsync({
                      syncStatus: 'active',
                      selectedMerchantId: selectedMerchant.id,
                      selectedMerchantName: selectedMerchant.name,
                      selectedAggregatorId:
                        merchantsQuery.data?.find(
                          (m) => m.id === selectedMerchant.id,
                        )?.aggregatorId || '',
                    })
                    toast.success('Sync started')
                  } catch (err) {
                    toast.error(apiErrorMessage(err, 'Failed to start sync'))
                  }
                })()
              }}
              onPauseSync={() => {
                void (async () => {
                  try {
                    await putGmc.mutateAsync({
                      syncStatus: 'inactive',
                      selectedMerchantId: selectedMerchant?.id,
                      selectedMerchantName: selectedMerchant?.name,
                    })
                    toast.success('Sync paused')
                  } catch (err) {
                    toast.error(apiErrorMessage(err, 'Failed to pause sync'))
                  }
                })()
              }}
              onViewLogs={() =>
                navigate(siteSettingsPath(slug, 'integrations/gmc/sync-logs'))
              }
            />
          ) : undefined
        }
        footer={
          <IntegrationActionsBar
            showDisconnect
            disconnectDisabled={disconnect.isPending}
            onDisconnect={() => setConfirmDisconnect(true)}
          />
        }
      />
    )
  }

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs items={breadcrumbs} />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {meta.title}
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              {meta.description}
            </p>
          </div>
        </div>
        <IntegrationIdentityCard
          title={meta.title}
          description={meta.description}
          icon={meta.icon}
          isConnected={connected}
          syncStatus={syncStatus === 'active' ? 'active' : null}
        />

        {meta.kind === 'id'
          ? renderIdForm()
          : key === 'meta-cm'
            ? renderMetaCm()
            : renderGmc()}

        <ConfirmDialog
          open={confirmDisconnect}
          onOpenChange={setConfirmDisconnect}
          title="Disconnect integration"
          description={
            key === 'meta-cm' || key === 'gmc'
              ? `Remove ${meta.title} from this site? Catalog sync will stop for this site.`
              : `Remove ${meta.title} from this site? Tracking scripts will stop loading on your published site.`
          }
          confirmLabel="Disconnect"
          variant="destructive"
          loading={disconnect.isPending}
          onConfirm={() => void handleDisconnect()}
        />

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={(open) => {
            if (!open) cancelLeave()
          }}
          title="Discard changes?"
          description="You have unsaved changes. If you leave now, they will be lost."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          variant="destructive"
          onConfirm={confirmLeave}
        />
      </div>
    </div>
  )
}

export default IntegrationDetailSection

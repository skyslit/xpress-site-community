import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { KeyRoundIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import type { ApiKey } from '@/features/sites/api/api-keys.schemas'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '../../hooks/useApiKeys'
import { ApiKeysTable } from '../../components/settings/api-keys/ApiKeysTable'
import { CreateApiKeyDialog } from '../../components/settings/api-keys/CreateApiKeyDialog'
import { ApiConnectionDetails } from '../../components/settings/api-keys/ApiConnectionDetails'
import { ConnectedAppsCard } from '@/features/oauth/components/ConnectedAppsCard'

const ApiKeysSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const [createOpen, setCreateOpen] = useState(false)
  const [createDialogKey, setCreateDialogKey] = useState(0)
  const [revokeTarget, setRevokeTarget] = useState<ApiKey | null>(null)

  usePageTitle(`API Keys · ${site.name}`)

  const { data: apiKeys, isPending, isError, error, refetch } = useApiKeys(siteId)
  const createKey = useCreateApiKey(siteId)
  const revokeKey = useRevokeApiKey(siteId)

  const handleRevoke = async () => {
    if (!revokeTarget) return
    try {
      await revokeKey.mutateAsync(revokeTarget.id)
      toast.success(revokeTarget.status === 'active' ? 'API key revoked' : 'API key removed')
      setRevokeTarget(null)
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to revoke API key'))
    }
  }

  if (isPending) {
    return <ScreenLoader label="Loading API keys" />
  }

  if (isError || !apiKeys) {
    return (
      <ErrorState
        title="Couldn't load API keys"
        description={apiErrorMessage(error, 'Failed to load API keys.')}
        onRetry={() => void refetch()}
      />
    )
  }

  const createButton = (
    <Button
      type="button"
      className="cursor-pointer gap-1.5"
      disabled={createKey.isPending}
      onClick={() => {
        setCreateDialogKey((current) => current + 1)
        setCreateOpen(true)
      }}
    >
      <PlusIcon className="size-4" aria-hidden="true" />
      Create API key
    </Button>
  )

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[{ label: 'Settings', href: siteSettingsPath(slug) }, { label: 'API Keys' }]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              API Keys
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Create keys so your own apps and scripts can access this store. Keys expire within
              90 days.
            </p>
          </div>
          {createButton}
        </div>

        <ApiConnectionDetails siteId={siteId} />

        {apiKeys.length === 0 ? (
          <EmptyState
            icon={KeyRoundIcon}
            className="bg-white dark:bg-card"
            title="No API keys yet"
            description="Create a key to connect your own apps and scripts to this store."
            action={createButton}
          />
        ) : (
          <ApiKeysTable
            apiKeys={apiKeys}
            busy={revokeKey.isPending}
            onRevoke={(apiKey) => setRevokeTarget(apiKey)}
          />
        )}

        <ConnectedAppsCard siteId={siteId} />

        <CreateApiKeyDialog
          key={createDialogKey}
          open={createOpen}
          onOpenChange={setCreateOpen}
          loading={createKey.isPending}
          onCreate={(payload) => createKey.mutateAsync(payload)}
        />

        <ConfirmDialog
          open={Boolean(revokeTarget)}
          onOpenChange={(open) => {
            if (!open) setRevokeTarget(null)
          }}
          title={revokeTarget?.status === 'active' ? 'Revoke this API key?' : 'Remove this API key?'}
          description={
            revokeTarget?.status === 'active'
              ? `${revokeTarget.description || 'This key'} will stop working immediately. Apps using it will lose access. This can't be undone.`
              : 'This expired key will be removed from the list.'
          }
          confirmLabel={revokeTarget?.status === 'active' ? 'Revoke key' : 'Remove key'}
          variant="destructive"
          loading={revokeKey.isPending}
          onConfirm={() => void handleRevoke()}
        />
      </div>
    </div>
  )
}

export default ApiKeysSection

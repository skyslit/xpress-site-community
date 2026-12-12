import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { apiErrorMessage } from '@/lib/http/errors'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useCustomScripts,
  usePutCustomScripts,
} from '../../hooks/useSiteIntegrations'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { isCustomScriptPlacement } from '@/features/sites/lib/site-integrations'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const CustomScriptSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '', placement: placementParam } = useParams<{
    slug: string
    placement: string
  }>()
  const placement = isCustomScriptPlacement(placementParam)
    ? placementParam
    : null
  const isHead = placement === 'head'
  const title = isHead ? 'Custom <head> script' : 'Custom <body> script'
  const description = isHead
    ? 'Scripts injected into the document head on your published site.'
    : 'Scripts injected before the closing body tag on your published site.'

  const { data, isPending, isError, refetch } = useCustomScripts(site.siteId)
  const putScripts = usePutCustomScripts(site.siteId)

  const saved =
    placement && data ? (isHead ? data.headScript : data.bodyScript) : ''
  const [draft, setDraft] = useState(saved)
  const isDirty = draft !== saved
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)

  useEffect(() => {
    setDraft(saved)
  }, [saved, placement])

  usePageTitle(
    placement ? `${title} · ${site.name}` : `Custom script · ${site.name}`,
  )

  if (!placement) {
    return (
      <ErrorState
        title="Script placement not found"
        description="Choose a head or body custom script."
      />
    )
  }

  if (isPending) {
    return <ScreenLoader label="Loading custom scripts" />
  }

  if (isError || !data) {
    return (
      <ErrorState
        title="Couldn't load custom scripts"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  const handleSave = async () => {
    try {
      await putScripts.mutateAsync(
        isHead
          ? { headScript: draft, bodyScript: data.bodyScript }
          : { headScript: data.headScript, bodyScript: draft },
      )
      toast.success('Script saved')
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Failed to save script'))
    }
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
            { label: isHead ? 'Head script' : 'Body script' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {title}
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              {description}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="action"
              className="gap-1.5"
              disabled={!isDirty || putScripts.isPending}
              loading={putScripts.isPending}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              Save
            </Button>
          </div>
        </div>
        <SettingsCard divided={false}>
          <div className="space-y-2 px-4 py-4">
            <p className="text-sm font-medium text-foreground">
              {isHead ? 'Head script' : 'Body script'}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Paste JavaScript or HTML snippet. Leave blank to remove the
              script.
            </p>
            <Textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={
                isHead
                  ? '<!-- e.g. meta tags or analytics snippet -->'
                  : '<!-- e.g. chat widget or tracking pixel -->'
              }
              className="min-h-56 font-mono text-[13px]"
              spellCheck={false}
            />
          </div>
        </SettingsCard>
      </div>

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
  )
}

export default CustomScriptSection

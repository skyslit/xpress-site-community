import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { SaveIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { apiErrorMessage } from '@/lib/http/errors'
import type { Branding } from '@/features/sites/api/branding.schemas'
import { ColorPicker } from '../../components/design/ColorPicker'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { useBranding, useUpdateBranding } from '../../hooks/useBranding'

const BrandingSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const { data: branding, isPending, isError, refetch } = useBranding(siteId)
  const updateBranding = useUpdateBranding(siteId)

  usePageTitle(`Branding · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading branding" />
  }

  if (isError || !branding) {
    return (
      <ErrorState
        title="Couldn't load branding"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <BrandingForm
      key={siteId}
      slug={slug}
      initial={branding}
      saving={updateBranding.isPending}
      onSave={updateBranding.mutateAsync}
    />
  )
}

type BrandingFormProps = {
  slug: string
  initial: Branding
  saving: boolean
  onSave: (next: Branding) => Promise<Branding>
}

const BrandingForm = ({
  slug,
  initial,
  saving,
  onSave,
}: BrandingFormProps) => {
  const [baseline, setBaseline] = useState(initial)
  const [form, setForm] = useState(initial)

  const isDirty =
    form.primaryColor !== baseline.primaryColor ||
    form.primaryColorName !== baseline.primaryColorName
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const handleSave = async () => {
    try {
      const saved = await onSave(form)
      setBaseline(saved)
      setForm(saved)
      toast.success('Branding saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save branding'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Branding' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Branding
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Primary button colour used across your storefront.
            </p>
          </div>
          <div ref={headerSaveRef} className="inline-flex shrink-0">
            <Button
              className="gap-2"
              disabled={saving || !isDirty}
              loading={saving}
              onClick={() => void handleSave()}
            >
              <SaveIcon className="size-4" aria-hidden="true" />
              <span className="sm:hidden">Save</span>
              <span className="hidden sm:inline">Save Changes</span>
            </Button>
          </div>
        </div>
        <SettingsCard title="Primary button colour" divided={false}>
          <div className="p-4">
            <ColorPicker
              value={form.primaryColor}
              disabled={saving}
              aria-label="Choose primary button colour"
              title="Primary button colour"
              onChange={(next) =>
                setForm({
                  primaryColor: next.hex,
                  primaryColorName: next.name,
                })
              }
            />
          </div>
        </SettingsCard>
      </div>
      <StickySaveFooter
        visible={!headerSaveInView}
        disabled={saving || !isDirty}
        loading={saving}
        onSave={() => void handleSave()}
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
  )
}

export default BrandingSection

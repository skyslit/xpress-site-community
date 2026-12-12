import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { CropIcon, ImageIcon, SaveIcon, UploadIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteDesignPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { deepEqual } from '@/lib/deep-equal'
import { apiErrorMessage } from '@/lib/http/errors'
import type {
  BasicInfo,
  LogoSize,
} from '@/features/sites/api/basic-info.schemas'
import { DesignField } from '../../components/design/DesignField'
import { MediaCropDialog } from '../../components/media/MediaCropStep'
import { MediaPickerDialog } from '../../components/media/MediaPickerDialog'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { useBasicInfo, useUpdateBasicInfo } from '../../hooks/useBasicInfo'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

const LOGO_SIZES: { id: LogoSize; label: string }[] = [
  { id: 'small', label: 'Small' },
  { id: 'medium', label: 'Medium' },
  { id: 'large', label: 'Large' },
]

const BasicInfoSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const { data: basicInfo, isPending, isError, refetch } = useBasicInfo(siteId)
  const updateBasicInfo = useUpdateBasicInfo(siteId)

  usePageTitle(`Basic Info · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading basic info" />
  }

  if (isError || !basicInfo) {
    return (
      <ErrorState
        title="Couldn't load basic info"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <BasicInfoForm
      key={siteId}
      siteId={siteId}
      slug={slug}
      siteName={site.name}
      initial={basicInfo}
      saving={updateBasicInfo.isPending}
      onSave={updateBasicInfo.mutateAsync}
    />
  )
}

type BasicInfoFormProps = {
  siteId: string
  slug: string
  siteName: string
  initial: BasicInfo
  saving: boolean
  onSave: (next: BasicInfo) => Promise<BasicInfo>
}

const BasicInfoForm = ({
  siteId,
  slug,
  siteName,
  initial,
  saving,
  onSave,
}: BasicInfoFormProps) => {
  const [baseline, setBaseline] = useState(initial)
  const [form, setForm] = useState<BasicInfo>(initial)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  const isDirty = !deepEqual(form, baseline)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const logoPreview = form.logo.imageId
    ? getSiteAssetUrl(siteId, form.logo.imageId)
    : null

  const handleSave = async () => {
    const next: BasicInfo = {
      ...form,
      businessName: form.businessName.trim(),
      country: form.country.trim(),
      gstin: form.gstin.trim(),
    }

    if (!next.businessName) {
      toast.error('Business name is required')
      return
    }
    if (!next.country) {
      toast.error('Country is required')
      return
    }

    try {
      const saved = await onSave(next)
      setBaseline(saved)
      setForm(saved)
      toast.success('Basic info saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save basic info'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Basic Info' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Basic Info
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Logo, business name, country and GST details shown on your site.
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
        <div className="grid gap-6 lg:grid-cols-[minmax(240px,300px)_1fr] lg:items-start lg:gap-8">
          <SettingsCard title="Logo">
            <div className="space-y-3 px-4 py-4">
              <p className="text-xs text-muted-foreground">
                Recommended: wide logo (~360×100 px, 3.6:1)
              </p>
              {logoPreview ? (
                <div className="space-y-3">
                  <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/30 p-3">
                    <img
                      src={logoPreview}
                      alt={`${form.businessName || siteName} logo`}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1 gap-1.5"
                      disabled={saving}
                      onClick={() =>
                        setCropImageId(form.logo.originalImageId || form.logo.imageId)
                      }
                    >
                      <CropIcon className="size-3.5" aria-hidden="true" />
                      Crop
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="flex-1"
                      disabled={saving}
                      onClick={() => setGalleryOpen(true)}
                    >
                      <UploadIcon aria-hidden="true" />
                      Change logo
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setGalleryOpen(true)}
                  className="flex h-28 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 text-center transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-action/10 text-action">
                    <ImageIcon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    Upload logo
                  </span>
                  <span className="text-xs text-muted-foreground">
                    PNG or JPG from your gallery
                  </span>
                </button>
              )}
            </div>
            <DesignField
              id="logo-size"
              label="Logo size"
              description="How large the logo appears in your store header."
            >
              <div
                id="logo-size"
                role="radiogroup"
                aria-label="Logo size"
                className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
              >
                {LOGO_SIZES.map((size) => (
                  <button
                    key={size.id}
                    type="button"
                    role="radio"
                    aria-checked={form.logo.size === size.id}
                    disabled={saving}
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        logo: { ...prev.logo, size: size.id },
                      }))
                    }
                    className={cn(
                      'cursor-pointer rounded-md px-2 py-2 text-sm font-medium transition-colors',
                      form.logo.size === size.id
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {size.label}
                  </button>
                ))}
              </div>
            </DesignField>
          </SettingsCard>

          <SettingsCard title="Business details">
            <DesignField id="business-name" label="Business name">
              <Input
                id="business-name"
                value={form.businessName}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, businessName: e.target.value }))
                }
                placeholder="Your store name"
              />
            </DesignField>
            <DesignField id="country" label="Country">
              <Input
                id="country"
                value={form.country}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, country: e.target.value }))
                }
                placeholder="Country"
              />
            </DesignField>
            <DesignField
              id="gstin"
              label="GST number"
              description="Optional. Shown on invoices and your store when provided."
            >
              <Input
                id="gstin"
                value={form.gstin}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    gstin: e.target.value.toUpperCase(),
                  }))
                }
                placeholder="Add GST number"
                autoCapitalize="characters"
              />
            </DesignField>
          </SettingsCard>
        </div>

          <MediaPickerDialog
            open={galleryOpen}
            siteId={siteId}
            cropType="logo"
            onComplete={({ croppedImageId, originalImageId }) => {
              setForm((prev) => ({
                ...prev,
                logo: {
                  ...prev.logo,
                  imageId: croppedImageId,
                  originalImageId,
                },
              }))
              setGalleryOpen(false)
            }}
            onCancel={() => setGalleryOpen(false)}
          />
          <MediaCropDialog
            siteId={siteId}
            imageId={cropImageId}
            cropType="logo"
            onComplete={({ croppedImageId, originalImageId }) => {
              setForm((prev) => ({
                ...prev,
                logo: {
                  ...prev.logo,
                  imageId: croppedImageId,
                  originalImageId,
                },
              }))
            }}
            onClose={() => setCropImageId(null)}
          />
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

export default BasicInfoSection

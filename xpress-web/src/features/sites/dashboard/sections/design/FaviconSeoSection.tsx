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
import { Textarea } from '@/components/ui/textarea'
import { deepEqual } from '@/lib/deep-equal'
import { apiErrorMessage } from '@/lib/http/errors'
import type { FaviconSeo } from '@/features/sites/api/favicon-seo.schemas'
import { DesignField } from '../../components/design/DesignField'
import { MediaCropDialog } from '../../components/media/MediaCropStep'
import { MediaPickerDialog } from '../../components/media/MediaPickerDialog'
import { SettingsCard } from '../../components/settings/SettingsCard'
import { StickySaveFooter } from '../../components/settings/StickySaveFooter'
import { useIsInView } from '../../hooks/useIsInView'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import { useFaviconSeo, useUpdateFaviconSeo } from '../../hooks/useFaviconSeo'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'

const FaviconSeoSection = () => {
  const { site } = useSiteDashboardContext()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const {
    data: faviconSeo,
    isPending,
    isError,
    refetch,
  } = useFaviconSeo(siteId)
  const updateFaviconSeo = useUpdateFaviconSeo(siteId)

  usePageTitle(`Favicon & SEO · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading favicon & SEO" />
  }

  if (isError || !faviconSeo) {
    return (
      <ErrorState
        title="Couldn't load favicon & SEO"
        description="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <FaviconSeoForm
      key={siteId}
      siteId={siteId}
      slug={slug}
      siteName={site.name}
      initial={faviconSeo}
      saving={updateFaviconSeo.isPending}
      onSave={updateFaviconSeo.mutateAsync}
    />
  )
}

type FaviconSeoFormProps = {
  siteId: string
  slug: string
  siteName: string
  initial: FaviconSeo
  saving: boolean
  onSave: (next: FaviconSeo) => Promise<FaviconSeo>
}

const FaviconSeoForm = ({
  siteId,
  slug,
  siteName,
  initial,
  saving,
  onSave,
}: FaviconSeoFormProps) => {
  const [baseline, setBaseline] = useState(initial)
  const [form, setForm] = useState<FaviconSeo>(initial)
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  const isDirty = !deepEqual(form, baseline)
  const { confirmOpen, confirmLeave, cancelLeave } =
    useUnsavedChangesGuard(isDirty)
  const { ref: headerSaveRef, inView: headerSaveInView } =
    useIsInView<HTMLDivElement>()

  const faviconPreview = form.favicon.imageId
    ? getSiteAssetUrl(siteId, form.favicon.imageId)
    : null

  const handleSave = async () => {
    try {
      const saved = await onSave(form)
      setBaseline(saved)
      setForm(saved)
      toast.success('Favicon & SEO saved')
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save favicon & SEO'))
    }
  }

  return (
    <div className="flex min-h-full w-full flex-1 flex-col">
      <div className="page-width mb-[100px] flex-1 space-y-6 pt-4 max-md:space-y-4 lg:mb-[200px]">
        <AppBreadcrumbs
          items={[
            { label: 'Design', href: siteDesignPath(slug) },
            { label: 'Favicon & SEO' },
          ]}
        />
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              Favicon & SEO
            </h1>
            <p className="text-sm text-black max-lg:hidden dark:text-foreground">
              Favicon and search metadata for your storefront.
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
          <SettingsCard title="Favicon">
            <div className="space-y-3 px-4 py-4">
              <p className="text-xs text-muted-foreground">
                Recommended size: 32×32 or 64×64 px
              </p>
              {faviconPreview ? (
                <div className="space-y-3">
                  <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/30 p-3">
                    <img
                      src={faviconPreview}
                      alt={`${siteName} favicon`}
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
                        setCropImageId(
                          form.favicon.originalImageId || form.favicon.imageId,
                        )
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
                      Change favicon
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
                    Upload favicon
                  </span>
                  <span className="text-xs text-muted-foreground">
                    PNG or ICO from your gallery
                  </span>
                </button>
              )}
            </div>
          </SettingsCard>

          <SettingsCard title="Search metadata">
            <DesignField
              id="meta-title"
              label="Meta title"
              description="Shown in browser tabs and search results."
            >
              <Input
                id="meta-title"
                value={form.metaTitle}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, metaTitle: e.target.value }))
                }
                placeholder="Page title"
                maxLength={70}
              />
            </DesignField>
            <DesignField
              id="meta-description"
              label="Meta description"
              description="Short summary for search engines."
            >
              <Textarea
                id="meta-description"
                value={form.metaDescription}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    metaDescription: e.target.value,
                  }))
                }
                placeholder="Describe your store"
                rows={4}
                maxLength={160}
              />
            </DesignField>
            <DesignField
              id="llms-txt"
              label="LLM description"
              description="Served at /llms.txt for AI crawlers. Leave empty to return 404."
            >
              <Textarea
                id="llms-txt"
                value={form.llmsTxt}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    llmsTxt: e.target.value,
                  }))
                }
                placeholder="Describe your store for AI assistants…"
                rows={6}
              />
            </DesignField>
          </SettingsCard>
        </div>

          <MediaPickerDialog
            open={galleryOpen}
            siteId={siteId}
            cropType="favicon"
            onComplete={({ croppedImageId, originalImageId }) => {
              setForm((prev) => ({
                ...prev,
                favicon: {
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
            cropType="favicon"
            onComplete={({ croppedImageId, originalImageId }) => {
              setForm((prev) => ({
                ...prev,
                favicon: {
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

export default FaviconSeoSection

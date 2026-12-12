import { useState, type SubmitEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CheckIcon, CropIcon, ImageIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteCategoriesPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { categoriesErrorMessage } from '@/features/sites/api/categories.messages'
import { CATEGORY_SUBTITLE_MAX } from '@/features/sites/lib/categories'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useCreateCategory } from '../hooks/useCategories'
import { MediaCropDialog } from '../components/media/MediaCropStep'
import { MediaPickerDialog } from '../components/media/MediaPickerDialog'

type FormState = {
  title: string
  subtitle: string
  bannerImageId: string | null
}

const CategoryFormSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const createMutation = useCreateCategory(siteId)

  const [form, setForm] = useState<FormState>({
    title: '',
    subtitle: '',
    bannerImageId: null,
  })
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  usePageTitle(`New Category · ${site.name}`)

  const bannerPreview = form.bannerImageId
    ? getSiteAssetUrl(siteId, form.bannerImageId)
    : null
  const canSubmit = Boolean(form.title.trim()) && !createMutation.isPending

  const handleSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()

    try {
      const category = await createMutation.mutateAsync({
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        bannerImage: form.bannerImageId,
      })
      toast.success('Category created')
      navigate(siteCategoriesPath(slug, category._id), {
        state: { openAddProducts: true },
      })
    } catch (error) {
      toast.error(categoriesErrorMessage(error, 'Failed to create category'))
    }
  }

  return (
    <>
      <form
        onSubmit={(event) => void handleSubmit(event)}
        className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl"
      >
        <AppBreadcrumbs
          items={[
            { label: 'Categories', href: siteCategoriesPath(slug) },
            { label: 'New' },
          ]}
        />

        <PageHeader
          title="New Category"
          description="Create a category to organize products on your store."
          className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
          actions={
            <Button
              type="submit"
              className="gap-1.5"
              disabled={!canSubmit}
              loading={createMutation.isPending}
            >
              <CheckIcon className="size-4" aria-hidden="true" />
              Create
            </Button>
          }
        />

        <div className="grid gap-6 lg:grid-cols-[2fr_5fr] lg:items-start lg:gap-8">
          <div className="min-w-0 space-y-3">
            {bannerPreview ? (
              <div className="relative overflow-hidden rounded-xl border border-border bg-muted/30">
                <img
                  src={bannerPreview}
                  alt=""
                  className="aspect-[2.4/1] w-full object-cover lg:aspect-square"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute top-2 right-2 size-8 rounded-full"
                  onClick={() =>
                    setForm((prev) => ({ ...prev, bannerImageId: null }))
                  }
                  aria-label="Remove image"
                >
                  <XIcon className="size-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute inset-x-2 bottom-2 z-10 h-8 gap-1.5 bg-black/55 text-white shadow-none hover:bg-black/70 hover:text-white"
                  onClick={() => {
                    if (form.bannerImageId) setCropImageId(form.bannerImageId)
                  }}
                >
                  <CropIcon className="size-3.5" aria-hidden="true" />
                  Crop
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="flex aspect-[2.4/1] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 text-center transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:aspect-square"
              >
                <span className="flex size-10 items-center justify-center rounded-lg bg-action/10 text-action">
                  <ImageIcon className="size-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-foreground">
                  Choose banner image
                </span>
                <span className="text-xs text-muted-foreground">
                  Saved photos, stock, or upload from device
                </span>
              </button>
            )}
            {bannerPreview ? (
              <Button
                type="button"
                variant="outline"
                className="w-full gap-1.5"
                onClick={() => setGalleryOpen(true)}
              >
                <ImageIcon className="size-4" aria-hidden="true" />
                Replace image
              </Button>
            ) : null}
          </div>

          <div className="min-w-0">
            <section className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm">
              <Field>
                <FieldLabel htmlFor="category-title">Title *</FieldLabel>
                <Input
                  id="category-title"
                  value={form.title}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Enter category title"
                  autoComplete="off"
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="category-subtitle">Subtitle</FieldLabel>
                <Textarea
                  id="category-subtitle"
                  value={form.subtitle}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, subtitle: e.target.value }))
                  }
                  placeholder="Enter category subtitle"
                  rows={3}
                  maxLength={CATEGORY_SUBTITLE_MAX}
                />
                <p className="text-xs text-muted-foreground">
                  {form.subtitle.length} / {CATEGORY_SUBTITLE_MAX}
                </p>
              </Field>
            </section>
          </div>
        </div>
      </form>

      <MediaPickerDialog
        open={galleryOpen}
        siteId={siteId}
        cropType="banner"
        onComplete={(result) => {
          setGalleryOpen(false)
          setForm((prev) => ({
            ...prev,
            bannerImageId: result.croppedImageId,
          }))
          toast.success('Image selected')
        }}
        onCancel={() => setGalleryOpen(false)}
      />
      <MediaCropDialog
        siteId={siteId}
        imageId={cropImageId}
        cropType="banner"
        onComplete={(result) => {
          setForm((prev) => ({
            ...prev,
            bannerImageId: result.croppedImageId,
          }))
        }}
        onClose={() => setCropImageId(null)}
      />
    </>
  )
}

export default CategoryFormSection

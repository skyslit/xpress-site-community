import { useState, type SubmitEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  CheckIcon,
  CropIcon,
  ImageIcon,
  PackageIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { collectionsErrorMessage } from '@/features/sites/api/collections.messages'
import {
  COLLECTION_SUBTITLE_MAX,
  getSiteAssetUrl,
  type StoreCollection,
} from '@/features/sites/lib/collections'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useUnsavedChangesGuard } from '../../hooks/useUnsavedChangesGuard'
import {
  useCollection,
  useCreateCollection,
  useDeleteCollection,
  useUpdateCollection,
} from '../../hooks/useCollections'
import { MediaCropDialog } from '../../components/media/MediaCropStep'
import { MediaPickerDialog } from '../../components/media/MediaPickerDialog'

type FormState = {
  title: string
  subtitle: string
  bannerImageId: string | null
}

const toFormState = (collection?: StoreCollection): FormState =>
  collection
    ? {
        title: collection.title,
        subtitle: collection.subtitle,
        bannerImageId: collection.bannerImage || null,
      }
    : { title: '', subtitle: '', bannerImageId: null }

const CollectionFormFields = ({ collection }: { collection?: StoreCollection }) => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const isEdit = collection != null

  const [form, setForm] = useState<FormState>(() => toFormState(collection))
  const [baseline] = useState<FormState>(() => toFormState(collection))
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  const createMutation = useCreateCollection(siteId)
  const updateMutation = useUpdateCollection(siteId)
  const deleteMutation = useDeleteCollection(siteId)

  const submitPending = createMutation.isPending || updateMutation.isPending
  const isDirty =
    form.title !== baseline.title ||
    form.subtitle !== baseline.subtitle ||
    form.bannerImageId !== baseline.bannerImageId
  const { confirmOpen, confirmLeave, cancelLeave, allowLeave } =
    useUnsavedChangesGuard(isDirty)
  const canSubmit =
    Boolean(form.title.trim()) && !submitPending && (!isEdit || isDirty)

  usePageTitle(
    isEdit
      ? `${collection.title} · Collections · ${site.name}`
      : `New Collection · ${site.name}`,
  )

  const bannerPreview = form.bannerImageId
    ? getSiteAssetUrl(siteId, form.bannerImageId)
    : null

  const handleSave = async () => {
    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      bannerImage: form.bannerImageId,
    }

    try {
      if (collection) {
        await updateMutation.mutateAsync({
          collectionId: collection._id,
          payload,
        })
        toast.success('Collection updated')
      } else {
        await createMutation.mutateAsync(payload)
        toast.success('Collection created')
      }
      allowLeave()
      navigate(siteSettingsPath(slug, 'collections'))
    } catch (error) {
      toast.error(
        collectionsErrorMessage(
          error,
          isEdit
            ? 'Failed to update collection'
            : 'Failed to create collection',
        ),
      )
    }
  }

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    void handleSave()
  }

  const handleDelete = async (collectionId: string) => {
    try {
      await deleteMutation.mutateAsync(collectionId)
      toast.success('Collection deleted')
      allowLeave()
      navigate(siteSettingsPath(slug, 'collections'))
    } catch (error) {
      toast.error(collectionsErrorMessage(error, 'Failed to delete collection'))
      setDeleteOpen(false)
    }
  }

  return (
    <>
      <div className="page-muted">
        <form
          onSubmit={handleSubmit}
          className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4"
        >
          <AppBreadcrumbs
            items={[
              { label: 'Settings', href: siteSettingsPath(slug) },
              {
                label: 'Collections',
                href: siteSettingsPath(slug, 'collections'),
              },
              { label: isEdit ? collection.title : 'New' },
            ]}
          />

          <PageHeader
            title={isEdit ? 'Edit Collection' : 'New Collection'}
            description={
              isEdit
                ? 'Update collection details.'
                : 'Create a collection to group products on your store.'
            }
            className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
            actions={
              <div className="flex flex-wrap items-center gap-2">
                {collection ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      className="gap-1.5"
                      onClick={() =>
                        navigate(
                          siteSettingsPath(
                            slug,
                            `collections/${collection._id}/products`,
                          ),
                        )
                      }
                    >
                      <PackageIcon className="size-4" aria-hidden="true" />
                      Products
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Delete collection"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2Icon className="size-4 text-destructive" />
                    </Button>
                  </>
                ) : null}
                <Button
                  type="submit"
                  className="gap-1.5"
                  disabled={!canSubmit}
                  loading={submitPending}
                >
                  <CheckIcon className="size-4" aria-hidden="true" />
                  {isEdit ? 'Save' : 'Create'}
                </Button>
              </div>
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
                  <FieldLabel htmlFor="collection-title">Title *</FieldLabel>
                  <Input
                    id="collection-title"
                    value={form.title}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder="Enter collection title"
                    autoComplete="off"
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor="collection-subtitle">Subtitle</FieldLabel>
                  <Textarea
                    id="collection-subtitle"
                    value={form.subtitle}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, subtitle: e.target.value }))
                    }
                    placeholder="Enter collection subtitle"
                    rows={3}
                    maxLength={COLLECTION_SUBTITLE_MAX}
                  />
                  <p className="text-xs text-muted-foreground">
                    {form.subtitle.length} / {COLLECTION_SUBTITLE_MAX}
                  </p>
                </Field>
              </section>
            </div>
          </div>
        </form>
      </div>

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

      {collection ? (
        <ConfirmDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete collection"
          description="Are you sure you want to delete this collection? This action cannot be undone."
          confirmLabel="Delete"
          variant="destructive"
          loading={deleteMutation.isPending}
          onConfirm={() => void handleDelete(collection._id)}
        />
      ) : null}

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
    </>
  )
}

const CollectionFormSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '', collectionId } = useParams<{
    slug: string
    collectionId?: string
  }>()

  const {
    data: collection,
    isPending,
    isError,
    error,
  } = useCollection(site.siteId, collectionId)

  if (!collectionId) {
    return <CollectionFormFields />
  }

  if (isPending) {
    return <ScreenLoader label="Loading collection" />
  }

  if (isError || !collection) {
    return (
      <ErrorState
        title="Couldn't load collection"
        description={collectionsErrorMessage(
          error,
          'This collection may have been removed.',
        )}
        retryLabel="Back to collections"
        onRetry={() => navigate(siteSettingsPath(slug, 'collections'))}
      />
    )
  }

  return <CollectionFormFields key={collection._id} collection={collection} />
}

export default CollectionFormSection

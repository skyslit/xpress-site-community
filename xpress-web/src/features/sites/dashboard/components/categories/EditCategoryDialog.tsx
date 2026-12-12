import { useEffect, useState } from 'react'
import { CropIcon, ImageIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { categoriesErrorMessage } from '@/features/sites/api/categories.messages'
import {
  CATEGORY_SUBTITLE_MAX,
  type StoreCategory,
  type UpdateCategoryPayload,
} from '@/features/sites/lib/categories'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { useUpdateCategory } from '../../hooks/useCategories'
import { MediaCropDialog } from '../media/MediaCropStep'
import { MediaPickerDialog } from '../media/MediaPickerDialog'

type CategoryEditForm = {
  title: string
  subtitle: string
  bannerImageId: string | null
}

type EditCategoryDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  siteId: string
  category: StoreCategory
}

export const EditCategoryDialog = ({
  open,
  onOpenChange,
  siteId,
  category,
}: EditCategoryDialogProps) => {
  const updateMutation = useUpdateCategory(siteId)
  const [form, setForm] = useState<CategoryEditForm>({
    title: category.title,
    subtitle: category.subtitle,
    bannerImageId: category.bannerImage || null,
  })
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setForm({
      title: category.title,
      subtitle: category.subtitle,
      bannerImageId: category.bannerImage || null,
    })
  }, [category, open])

  const bannerPreview = form.bannerImageId
    ? getSiteAssetUrl(siteId, form.bannerImageId)
    : null

  const isDirty =
    form.title !== category.title ||
    form.subtitle !== category.subtitle ||
    form.bannerImageId !== (category.bannerImage || null)

  const handleSave = async () => {
    if (!form.title.trim()) {
      toast.error('Category title is required')
      return
    }

    const payload: UpdateCategoryPayload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      bannerImage: form.bannerImageId,
    }

    try {
      await updateMutation.mutateAsync({ categoryId: category._id, payload })
      toast.success('Category updated')
      onOpenChange(false)
    } catch (error) {
      toast.error(categoriesErrorMessage(error, 'Failed to update category'))
    }
  }

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (updateMutation.isPending) return
          if (!next) setCropImageId(null)
          onOpenChange(next)
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit category</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-3">
              {bannerPreview ? (
                <div className="relative overflow-hidden rounded-xl border border-border bg-muted/30">
                  <img
                    src={bannerPreview}
                    alt=""
                    className="aspect-[2.4/1] w-full object-cover"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="absolute top-2 right-2 size-8 rounded-full"
                    onClick={() => setForm((prev) => ({ ...prev, bannerImageId: null }))}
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
                  className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 px-4 py-8 text-center transition-colors hover:bg-muted/50"
                >
                  <span className="flex size-10 items-center justify-center rounded-lg bg-action/10 text-action">
                    <ImageIcon className="size-5" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-medium text-foreground">
                    Choose banner image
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

            <Field>
              <FieldLabel htmlFor="edit-category-title">Title *</FieldLabel>
              <Input
                id="edit-category-title"
                value={form.title}
                onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Enter category title"
                autoComplete="off"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="edit-category-subtitle">Subtitle</FieldLabel>
              <Textarea
                id="edit-category-subtitle"
                value={form.subtitle}
                onChange={(e) => {
                  const next = e.target.value
                  if (next.length <= CATEGORY_SUBTITLE_MAX) {
                    setForm((prev) => ({ ...prev, subtitle: next }))
                  }
                }}
                placeholder="Enter category subtitle"
                rows={3}
                maxLength={CATEGORY_SUBTITLE_MAX}
              />
              <p className="text-xs text-muted-foreground">
                {form.subtitle.length} / {CATEGORY_SUBTITLE_MAX}
              </p>
            </Field>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={updateMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void handleSave()}
              loading={updateMutation.isPending}
              disabled={!isDirty || !form.title.trim()}
            >
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MediaPickerDialog
        open={galleryOpen}
        siteId={siteId}
        cropType="banner"
        onComplete={(result) => {
          setGalleryOpen(false)
          setForm((prev) => ({ ...prev, bannerImageId: result.croppedImageId }))
          toast.success('Image selected')
        }}
        onCancel={() => setGalleryOpen(false)}
      />
      <MediaCropDialog
        siteId={siteId}
        imageId={cropImageId}
        cropType="banner"
        onComplete={(result) => {
          setForm((prev) => ({ ...prev, bannerImageId: result.croppedImageId }))
        }}
        onClose={() => setCropImageId(null)}
      />
    </>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import {
  CheckCircle2Icon,
  CopyIcon,
  EyeOffIcon,
  GlobeIcon,
  Loader2Icon,
  MailIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteProductDetailPath, siteProductsPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import type { ProductReview } from '@/features/sites/api/product-reviews.schemas'
import type { ReviewStatusTab } from '@/features/sites/api/product-reviews.api'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { StorageFullModal } from '../components/media/StorageFullModal'
import { isMediaQuotaError } from '../components/media/media-quota'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useSiteMediaUsage } from '../hooks/useSiteFiles'
import { useProduct } from '../hooks/useProducts'
import {
  useCreateProductReview,
  useDeleteProductReview,
  useDeleteProductReviewPhoto,
  useProductReviews,
  useUpdateProductReview,
  useUpdateProductReviewStatus,
  useUploadProductReviewPhoto,
} from '../hooks/useProductReviews'
import { getReviewImageUrl } from '@/features/sites/lib/collections'
import { cn } from '@/lib/utils'
import { SettingsCard } from '../components/settings/SettingsCard'
import { ProductRatingStars } from '../components/products/product-detail/ProductRatingStars'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'

const STATUS_TABS: Array<{ key: ReviewStatusTab; label: string }> = [
  { key: 'pending', label: 'Pending' },
  { key: 'private', label: 'Private' },
  { key: 'public', label: 'Public' },
]

const RATING_FILTERS = ['all', '5', '4', '3', '2', '1'] as const
const MAX_REVIEW_IMAGES = 3

const formatReviewDate = (createdAt?: string) => {
  if (!createdAt) return ''
  try {
    return format(parseISO(createdAt), 'MMM d, yyyy · h:mm a')
  } catch {
    return ''
  }
}

export const ProductReviewsManageSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { slug = '', productId = '' } = useParams<{
    slug: string
    productId: string
  }>()
  const isUnpublished = searchParams.get('unpublished') === 'true'
  const siteId = site.siteId

  const [statusTab, setStatusTab] = useState<ReviewStatusTab>('public')
  const [ratingFilter, setRatingFilter] = useState<string>('all')
  const [withImages, setWithImages] = useState(false)
  const [page, setPage] = useState(1)
  const [createOpen, setCreateOpen] = useState(false)
  const [editingReview, setEditingReview] = useState<ProductReview | null>(null)
  const [deleteReview, setDeleteReview] = useState<ProductReview | null>(null)
  const [storageFullOpen, setStorageFullOpen] = useState(false)
  const mediaUsageQuery = useSiteMediaUsage(siteId, storageFullOpen)

  const { data: product } = useProduct(siteId, productId, {
    unpublished: isUnpublished,
  })

  const listParams = useMemo(
    () => ({
      page,
      limit: 10,
      statusTab,
      rating:
        ratingFilter === 'all' ? undefined : Number.parseInt(ratingFilter, 10),
      withImages,
      includeCounts: true,
    }),
    [page, statusTab, ratingFilter, withImages]
  )

  const { data, isPending, isFetching, isError, error, refetch } =
    useProductReviews(siteId, productId, listParams)

  const createMutation = useCreateProductReview(siteId, productId)
  const updateMutation = useUpdateProductReview(siteId, productId)
  const statusMutation = useUpdateProductReviewStatus(siteId, productId)
  const deleteMutation = useDeleteProductReview(siteId, productId)
  const uploadPhotoMutation = useUploadProductReviewPhoto(siteId, productId)
  const deletePhotoMutation = useDeleteProductReviewPhoto(siteId, productId)

  usePageTitle(product ? `Reviews · ${product.name}` : `Reviews · ${site.name}`)

  const reviews = data?.reviews ?? []
  const pagination = data?.pagination
  const lastCountsRef = useRef(data?.counts)
  if (data?.counts) lastCountsRef.current = data.counts
  const counts = data?.counts ?? lastCountsRef.current
  const isListLoading = isPending || (isFetching && !data)

  if (isUnpublished) {
    return (
      <div className="space-y-6">
        <ErrorState
          title="Reviews unavailable"
          description="Publish this product before managing customer reviews."
        />
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              navigate(siteProductDetailPath(slug, productId, true))
            }
          >
            Back to product
          </Button>
        </div>
      </div>
    )
  }

  const handleApprove = async (review: ProductReview) => {
    try {
      await statusMutation.mutateAsync({
        reviewId: review._id,
        status: 'public',
      })
      toast.success('Review published')
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not publish review'))
    }
  }

  const handleMakePrivate = async (review: ProductReview) => {
    try {
      await statusMutation.mutateAsync({
        reviewId: review._id,
        status: 'private',
      })
      toast.success('Review moved to private')
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not update review'))
    }
  }

  const handleDelete = async () => {
    if (!deleteReview) return
    try {
      await deleteMutation.mutateAsync(deleteReview._id)
      toast.success('Review deleted')
      setDeleteReview(null)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not delete review'))
    }
  }

  const openStorageFullModal = () => {
    setStorageFullOpen(true)
  }

  const handleUploadPhoto = async (review: ProductReview, file: File) => {
    try {
      await uploadPhotoMutation.mutateAsync({ reviewId: review._id, file })
      toast.success('Photo added')
    } catch (error) {
      if (isMediaQuotaError(error)) {
        openStorageFullModal()
        return
      }
      toast.error(productsErrorMessage(error, 'Could not upload photo'))
    }
  }

  const handleRemovePhoto = async (
    review: ProductReview,
    photoPath: string
  ) => {
    try {
      await deletePhotoMutation.mutateAsync({
        reviewId: review._id,
        photoPath,
      })
      toast.success('Photo removed')
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not remove photo'))
    }
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-4xl flex-col space-y-6 pt-4 max-md:space-y-4 2xl:max-w-6xl">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <AppBreadcrumbs
            items={[
              { label: 'Products', href: siteProductsPath(slug) },
              {
                label: product?.name ?? 'Product',
                href: siteProductDetailPath(slug, productId, isUnpublished),
              },
              { label: 'Reviews' },
            ]}
          />
        </div>
        <div className="mx-auto w-full space-y-6 max-md:space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-lg font-semibold tracking-tight text-foreground md:text-2xl">
                Customer Reviews
              </h1>
              <p className="text-sm text-black max-lg:hidden dark:text-foreground">
                {product?.name}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                <span className="sm:hidden">Add</span>
                <span className="hidden sm:inline">Add Review</span>
              </Button>
            </div>
          </div>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {STATUS_TABS.map((tab) => (
                <Button
                  key={tab.key}
                  type="button"
                  size="sm"
                  variant={statusTab === tab.key ? 'default' : 'outline'}
                  onClick={() => {
                    setStatusTab(tab.key)
                    setPage(1)
                  }}
                >
                  {tab.label}
                  {counts ? (
                    <span className="ml-1 text-xs opacity-80">
                      ({counts[tab.key]})
                    </span>
                  ) : null}
                </Button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {RATING_FILTERS.map((filter) => (
                <Button
                  key={filter}
                  type="button"
                  size="sm"
                  variant={ratingFilter === filter ? 'secondary' : 'ghost'}
                  onClick={() => {
                    setRatingFilter(filter)
                    setPage(1)
                  }}
                >
                  {filter === 'all' ? 'All ratings' : `${filter} stars`}
                </Button>
              ))}
              <Label className="ml-auto gap-2 text-sm font-normal text-muted-foreground">
                <Checkbox
                  checked={withImages}
                  onCheckedChange={(checked) => {
                    setWithImages(checked === true)
                    setPage(1)
                  }}
                />
                With photos
              </Label>
            </div>

            {isError ? (
              <ErrorState
                title="Couldn't load reviews"
                description={
                  error instanceof Error
                    ? error.message
                    : 'Try again in a moment.'
                }
                onRetry={() => void refetch()}
              />
            ) : isListLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="flex justify-center py-16"
              >
                <Loader2Icon
                  className="size-6 animate-spin text-muted-foreground"
                  aria-hidden="true"
                />
                <span className="sr-only">Loading reviews</span>
              </div>
            ) : reviews.length === 0 ? (
              <SettingsCard title="No Reviews" divided={false}>
                <p className="px-4 py-6 text-sm text-muted-foreground">
                  No Reviews match the current filters.
                </p>
              </SettingsCard>
            ) : (
              <div className={cn('space-y-3', isFetching && 'opacity-60')}>
                {reviews.map((review) => {
                  const canEdit = !review.emailVerified
                  const formattedDate = formatReviewDate(review.createdAt)
                  const isUploadingThis =
                    uploadPhotoMutation.isPending &&
                    uploadPhotoMutation.variables?.reviewId === review._id
                  const isStatusBusy =
                    statusMutation.isPending &&
                    statusMutation.variables?.reviewId === review._id

                  return (
                    <article
                      key={review._id}
                      className="rounded-xl border border-[#E5E5E5] bg-white p-4 dark:border-border dark:bg-card"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="font-plex line-clamp-2 text-base font-medium text-black dark:text-foreground">
                            {review.title}
                          </h3>
                          <p className="font-plex mt-1 text-[13px] font-normal text-[#737373]">
                            by {review.fullName}
                            {formattedDate ? ` · ${formattedDate}` : ''}
                          </p>
                          {!review.emailVerified ? (
                            <span className="font-plex mt-2 inline-flex rounded-xl bg-[#FEF3C7] px-2 py-1 text-[11px] font-medium text-[#92400E]">
                              Email not verified
                            </span>
                          ) : (
                            <span className="font-plex mt-2 inline-flex rounded-xl bg-[#DCFCE7] px-2 py-1 text-[11px] font-medium text-[#166534]">
                              Email verified
                            </span>
                          )}
                          {review.emailVerified && review.email ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="mt-2 h-auto max-w-full justify-start gap-1.5 px-0 text-left hover:bg-transparent"
                              onClick={() => {
                                void navigator.clipboard
                                  .writeText(review.email!)
                                  .then(
                                    () => toast.success('Email copied'),
                                    () => toast.error('Could not copy email')
                                  )
                              }}
                            >
                              <MailIcon
                                className="size-3.5 shrink-0 text-[#737373]"
                                aria-hidden="true"
                              />
                              <span className="font-plex min-w-0 truncate text-[13px] font-normal text-[#404040]">
                                {review.email}
                              </span>
                              <CopyIcon
                                className="size-3.5 shrink-0 text-[#007AFF]"
                                aria-hidden="true"
                              />
                            </Button>
                          ) : null}
                        </div>
                        <ProductRatingStars rating={review.rating} size="sm" />
                      </div>

                      <p className="font-plex mt-3 text-sm leading-[21px] font-normal whitespace-pre-wrap text-[#404040]">
                        {review.review}
                      </p>

                      <div className="mt-4">
                        <p className="font-plex mb-2 text-[13px] font-medium text-[#171717]">
                          Photos
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {review.media.map((item) => {
                            const isRemovingThisPhoto =
                              deletePhotoMutation.isPending &&
                              deletePhotoMutation.variables?.reviewId ===
                                review._id &&
                              deletePhotoMutation.variables?.photoPath ===
                                item.path

                            return (
                              <div key={item.path} className="relative">
                                <img
                                  src={getReviewImageUrl(item.path)}
                                  alt=""
                                  className="size-[72px] rounded-lg bg-[#F5F5F5] object-cover"
                                />
                                {canEdit ? (
                                  <Button
                                    type="button"
                                    size="icon-xs"
                                    loading={isRemovingThisPhoto}
                                    disabled={deletePhotoMutation.isPending}
                                    className="absolute top-1 right-1 size-5 rounded-full border-0 bg-black/60 text-white hover:bg-black/70 hover:text-white [&_svg:not([class*='size-'])]:size-3"
                                    onClick={() =>
                                      void handleRemovePhoto(review, item.path)
                                    }
                                    aria-label="Remove photo"
                                  >
                                    {!isRemovingThisPhoto ? (
                                      <XIcon aria-hidden="true" />
                                    ) : null}
                                  </Button>
                                ) : null}
                              </div>
                            )
                          })}
                          {canEdit &&
                          review.media.length < MAX_REVIEW_IMAGES ? (
                            <ReviewPhotoUploadButton
                              loading={isUploadingThis}
                              disabled={uploadPhotoMutation.isPending}
                              onSelect={(file) =>
                                void handleUploadPhoto(review, file)
                              }
                            />
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-[#F0F0F0] pt-3">
                        {statusTab === 'public' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            loading={isStatusBusy}
                            disabled={statusMutation.isPending}
                            className="font-plex h-auto gap-1.5 px-0 text-[#171717] hover:bg-transparent hover:text-[#171717]"
                            onClick={() => void handleMakePrivate(review)}
                          >
                            {!isStatusBusy ? (
                              <EyeOffIcon aria-hidden="true" />
                            ) : null}
                            Make it private
                          </Button>
                        ) : null}

                        {statusTab === 'private' ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            loading={isStatusBusy}
                            disabled={statusMutation.isPending}
                            className="font-plex h-auto gap-1.5 px-0 text-[#171717] hover:bg-transparent hover:text-[#171717]"
                            onClick={() => void handleApprove(review)}
                          >
                            {!isStatusBusy ? (
                              <GlobeIcon aria-hidden="true" />
                            ) : null}
                            Make it public
                          </Button>
                        ) : null}

                        {statusTab === 'pending' ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              loading={isStatusBusy}
                              disabled={statusMutation.isPending}
                              className="font-plex min-h-9 min-w-24 rounded-full bg-[#16A34A] px-3.5 text-white hover:bg-[#15803D] hover:text-white"
                              onClick={() => void handleApprove(review)}
                            >
                              {!isStatusBusy ? (
                                <CheckCircle2Icon aria-hidden="true" />
                              ) : null}
                              Publish
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              loading={isStatusBusy}
                              disabled={statusMutation.isPending}
                              className="font-plex h-auto gap-1.5 px-0 text-[#171717] hover:bg-transparent hover:text-[#171717]"
                              onClick={() => void handleMakePrivate(review)}
                            >
                              {!isStatusBusy ? (
                                <EyeOffIcon aria-hidden="true" />
                              ) : null}
                              Mark as private
                            </Button>
                          </>
                        ) : null}

                        {canEdit ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="font-plex h-auto gap-1.5 px-0 text-[#007AFF] hover:bg-transparent hover:text-[#007AFF]"
                            onClick={() => setEditingReview(review)}
                          >
                            <PencilIcon aria-hidden="true" />
                            Edit
                          </Button>
                        ) : null}

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className={cn(
                            'font-plex h-auto gap-1.5 px-0 text-[#EF4444] hover:bg-transparent hover:text-[#EF4444]',
                            !canEdit && 'ml-auto'
                          )}
                          onClick={() => setDeleteReview(review)}
                        >
                          <Trash2Icon aria-hidden="true" />
                          Delete
                        </Button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}

            {!isListLoading &&
            !isError &&
            pagination &&
            pagination.totalPages > 1 ? (
              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!pagination.hasPrevPage || isFetching}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {pagination.currentPage} of {pagination.totalPages}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!pagination.hasNextPage || isFetching}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      <ReviewFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Add review"
        description="Create a merchant-added review for this product."
        confirmLabel="Add review"
        includeEmail
        loading={createMutation.isPending}
        onSubmit={async (payload) => {
          if (!payload.email) return
          try {
            await createMutation.mutateAsync({
              fullName: payload.fullName,
              email: payload.email,
              rating: payload.rating,
              title: payload.title,
              review: payload.review,
            })
            toast.success('Review added')
            setCreateOpen(false)
          } catch (error) {
            toast.error(productsErrorMessage(error, 'Could not add review'))
          }
        }}
      />

      <ReviewFormDialog
        open={editingReview !== null}
        onOpenChange={(open) => {
          if (!open) setEditingReview(null)
        }}
        title="Edit review"
        description="Only unverified reviews can be edited."
        confirmLabel="Save"
        loading={updateMutation.isPending}
        initialValues={
          editingReview
            ? {
                fullName: editingReview.fullName,
                rating: editingReview.rating,
                title: editingReview.title,
                review: editingReview.review,
              }
            : undefined
        }
        onSubmit={async (payload) => {
          if (!editingReview) return
          try {
            await updateMutation.mutateAsync({
              reviewId: editingReview._id,
              payload: {
                fullName: payload.fullName,
                rating: payload.rating,
                title: payload.title,
                review: payload.review,
              },
            })
            toast.success('Review updated')
            setEditingReview(null)
          } catch (error) {
            toast.error(productsErrorMessage(error, 'Could not update review'))
          }
        }}
      />

      <ConfirmDialog
        open={deleteReview !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteReview(null)
        }}
        title="Delete review?"
        description="This permanently deletes the review."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
      />

      <StorageFullModal
        open={storageFullOpen}
        usage={mediaUsageQuery.data ?? null}
        onClose={() => setStorageFullOpen(false)}
      />
    </>
  )
}

type ReviewFormValues = {
  fullName: string
  email?: string
  rating: number
  title: string
  review: string
}

type ReviewFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  confirmLabel: string
  includeEmail?: boolean
  loading?: boolean
  initialValues?: Omit<ReviewFormValues, 'email'>
  onSubmit: (payload: ReviewFormValues) => void | Promise<void>
}

const ReviewFormDialog = ({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  includeEmail = false,
  loading = false,
  initialValues,
  onSubmit,
}: ReviewFormDialogProps) => {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [rating, setRating] = useState(5)
  const [reviewTitle, setReviewTitle] = useState('')
  const [reviewBody, setReviewBody] = useState('')

  useEffect(() => {
    if (!open) return
    setFullName(initialValues?.fullName ?? '')
    setEmail('')
    setRating(initialValues?.rating ?? 5)
    setReviewTitle(initialValues?.title ?? '')
    setReviewBody(initialValues?.review ?? '')
  }, [open, initialValues])

  const canSubmit =
    fullName.trim().length > 0 &&
    reviewTitle.trim().length > 0 &&
    (!includeEmail || email.trim().length > 0)

  const handleSubmit = () => {
    if (!canSubmit) return
    void onSubmit({
      fullName: fullName.trim(),
      email: includeEmail ? email.trim() : undefined,
      rating,
      title: reviewTitle.trim(),
      review: reviewBody,
    })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (loading && !next) return
        onOpenChange(next)
      }}
    >
      <DialogContent showCloseButton={!loading}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? (
            <DialogDescription>{description}</DialogDescription>
          ) : null}
        </DialogHeader>
        <div className="space-y-3">
          <Field>
            <FieldLabel>Full name</FieldLabel>
            <Input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </Field>
          {includeEmail ? (
            <Field>
              <FieldLabel>Email</FieldLabel>
              <Input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
              />
            </Field>
          ) : null}
          <Field>
            <FieldLabel>Rating</FieldLabel>
            <ProductRatingStars rating={rating} onChange={setRating} />
          </Field>
          <Field>
            <FieldLabel>Title</FieldLabel>
            <Input
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel>Review</FieldLabel>
            <Textarea
              value={reviewBody}
              onChange={(e) => setReviewBody(e.target.value)}
              rows={4}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            loading={loading}
            disabled={!canSubmit}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type ReviewPhotoUploadButtonProps = {
  loading: boolean
  disabled: boolean
  onSelect: (file: File) => void
}

const ReviewPhotoUploadButton = ({
  loading,
  disabled,
  onSelect,
}: ReviewPhotoUploadButtonProps) => {
  const inputRef = useRef<HTMLInputElement>(null)

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onSelect(file)
          event.target.value = ''
        }}
      />
      <Button
        type="button"
        variant="outline"
        loading={loading}
        disabled={disabled}
        className="size-[72px] border-dashed border-[#E5E5E5] bg-[#FAFAFA] text-[#737373] hover:bg-[#F5F5F5] hover:text-[#737373]"
        onClick={() => inputRef.current?.click()}
        aria-label="Add photo"
      >
        {!loading ? (
          <PlusIcon className="size-[22px]" aria-hidden="true" />
        ) : null}
      </Button>
    </>
  )
}

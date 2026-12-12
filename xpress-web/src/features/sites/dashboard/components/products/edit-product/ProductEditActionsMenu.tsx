import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ChevronRightIcon,
  CopyIcon,
  EyeOffIcon,
  LinkIcon,
  MoreVerticalIcon,
  TagIcon,
  Trash2Icon,
  UploadIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  siteOffersPath,
  siteProductEditPath,
  siteProductsPath,
  siteUnpublishedProductsPath,
} from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { PromptDialog } from '@/components/common/PromptDialog'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import type { ProductDeleteBlockedOffer } from '@/features/sites/api/products.schemas'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { nextDuplicateProductName } from '@/features/sites/lib/duplicate-product-name'
import {
  useDeleteProduct,
  useDuplicateProduct,
  usePublishProduct,
  useUnpublishProduct,
  useUpdateProductSlug,
} from '../../../hooks/useProducts'

type ProductEditActionsMenuProps = {
  siteId: string
  slug: string
  productId: string
  productName: string
  productSlug?: string
  isUnpublished?: boolean
  allowLeave: () => void
}

export const ProductEditActionsMenu = ({
  siteId,
  slug,
  productId,
  productName,
  productSlug,
  isUnpublished = false,
  allowLeave,
}: ProductEditActionsMenuProps) => {
  const navigate = useNavigate()
  const duplicateMutation = useDuplicateProduct(siteId)
  const updateSlugMutation = useUpdateProductSlug(siteId)
  const unpublishMutation = useUnpublishProduct(siteId)
  const publishMutation = usePublishProduct(siteId)
  const deleteMutation = useDeleteProduct(siteId)

  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [slugOpen, setSlugOpen] = useState(false)
  const [unpublishOpen, setUnpublishOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [blockedOffers, setBlockedOffers] = useState<ProductDeleteBlockedOffer[]>([])
  const [blockedOpen, setBlockedOpen] = useState(false)
  const [blockedAction, setBlockedAction] = useState<'delete' | 'unpublish'>('delete')

  const handleDuplicate = async (name: string) => {
    try {
      const product = await duplicateMutation.mutateAsync({ productId, name })
      toast.success('Product duplicated')
      setDuplicateOpen(false)
      allowLeave()
      navigate(siteProductEditPath(slug, product._id))
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not duplicate product'))
    }
  }

  const handleUpdateSlug = async (newSlug: string) => {
    try {
      await updateSlugMutation.mutateAsync({ productId, slug: newSlug })
      toast.success('Product slug updated')
      setSlugOpen(false)
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not update slug'))
    }
  }

  const handleUnpublish = async () => {
    try {
      const result = await unpublishMutation.mutateAsync(productId)
      if (!result.success && result.blockedByOffers) {
        setUnpublishOpen(false)
        setBlockedAction('unpublish')
        setBlockedOffers(result.offers)
        setBlockedOpen(true)
        return
      }
      toast.success('Product unpublished')
      setUnpublishOpen(false)
      navigate(siteProductsPath(slug))
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not unpublish product'))
    }
  }

  const handlePublish = async () => {
    try {
      await publishMutation.mutateAsync(productId)
      toast.success('Product published')
      setPublishOpen(false)
      navigate(siteProductsPath(slug, productId))
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not publish product'))
    }
  }

  const handleDelete = async () => {
    try {
      const result = await deleteMutation.mutateAsync(productId)
      if (!result.success && result.blockedByOffers) {
        setDeleteOpen(false)
        setBlockedAction('delete')
        setBlockedOffers(result.offers)
        setBlockedOpen(true)
        return
      }
      toast.success('Product deleted')
      setDeleteOpen(false)
      navigate(isUnpublished ? siteUnpublishedProductsPath(slug) : siteProductsPath(slug))
    } catch (error) {
      toast.error(productsErrorMessage(error, 'Could not delete product'))
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="outline" size="icon-sm" aria-label="More actions">
            <MoreVerticalIcon className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48 w-auto">
          {isUnpublished ? (
            <DropdownMenuItem onClick={() => setPublishOpen(true)}>
              <UploadIcon className="size-4" aria-hidden="true" />
              Publish
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onClick={() => setDuplicateOpen(true)}>
            <CopyIcon className="size-4" aria-hidden="true" />
            Duplicate product
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setSlugOpen(true)}>
            <LinkIcon className="size-4" aria-hidden="true" />
            Edit slug
          </DropdownMenuItem>
          {!isUnpublished ? (
            <DropdownMenuItem onClick={() => setUnpublishOpen(true)}>
              <EyeOffIcon className="size-4" aria-hidden="true" />
              Unpublish
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2Icon className="size-4" aria-hidden="true" />
            Delete product
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <PromptDialog
        open={duplicateOpen}
        onOpenChange={setDuplicateOpen}
        title="Duplicate product"
        description="Create a copy of this product with a new name."
        label="Product name"
        defaultValue={nextDuplicateProductName(productName)}
        confirmLabel="Duplicate"
        loading={duplicateMutation.isPending}
        onConfirm={(name) => void handleDuplicate(name)}
      />

      <PromptDialog
        open={slugOpen}
        onOpenChange={setSlugOpen}
        title="Edit product slug"
        description="The slug is used in the product URL on your storefront."
        label="Slug"
        defaultValue={productSlug ?? ''}
        confirmLabel="Save slug"
        loading={updateSlugMutation.isPending}
        onConfirm={(newSlug) => void handleUpdateSlug(newSlug)}
      />

      <ConfirmDialog
        open={publishOpen}
        onOpenChange={setPublishOpen}
        title="Publish product?"
        description="This product will be visible on your store again."
        confirmLabel="Publish"
        loading={publishMutation.isPending}
        onConfirm={() => void handlePublish()}
      />

      <ConfirmDialog
        open={unpublishOpen}
        onOpenChange={setUnpublishOpen}
        title="Unpublish product?"
        description="This product will be removed from your store but kept as a draft you can publish later."
        confirmLabel="Unpublish"
        loading={unpublishMutation.isPending}
        onConfirm={() => void handleUnpublish()}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete product?"
        description="This permanently deletes the product. This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
      />

      <Dialog open={blockedOpen} onOpenChange={setBlockedOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="items-center text-center sm:text-center">
            <div className="mb-1 flex size-14 items-center justify-center rounded-full bg-[#FEF3F2]">
              <TagIcon className="size-6 text-[#B42318]" aria-hidden="true" />
            </div>
            <DialogTitle>
              {blockedAction === 'unpublish'
                ? "Can't unpublish this product"
                : "Can't delete this product"}
            </DialogTitle>
            <DialogDescription>
              {blockedOffers.length === 1
                ? `This product is part of an offer. Remove it from that offer before you can ${blockedAction} it.`
                : `This product is part of ${blockedOffers.length} offers. Remove it from these offers before you can ${blockedAction} it.`}
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-60 space-y-2 overflow-y-auto">
            {blockedOffers.map((offer) => (
              <li key={offer._id}>
                <Link
                  to={siteOffersPath(slug, `combos/${offer._id}`)}
                  onClick={() => setBlockedOpen(false)}
                  className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-3 py-3 transition-colors hover:bg-muted"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-background">
                    <TagIcon className="size-4 text-foreground" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {offer.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {offer.type === 'buy_get' ? 'Buy / Get offer' : 'Combo offer'}
                    </span>
                  </span>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
          <DialogFooter className="sm:justify-stretch">
            <Button type="button" className="w-full" onClick={() => setBlockedOpen(false)}>
              Got it
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

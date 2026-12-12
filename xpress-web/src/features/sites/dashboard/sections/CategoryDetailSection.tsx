import { useEffect, useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ImageIcon,
  MoreVerticalIcon,
  PackageIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteCategoriesPath } from '@/app/router/paths'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { categoriesErrorMessage } from '@/features/sites/api/categories.messages'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import { formatProductCountLabel, type CollectionProduct } from '@/features/sites/lib/collections'
import {
  CATEGORY_PRODUCTS_LIST_LIMIT,
  type CategoryProductsLocationState,
} from '@/features/sites/lib/categories'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import {
  useCategory,
  useCategoryProducts,
  useDeleteCategory,
  useRemoveCategoryProduct,
  useSyncCategoryProducts,
} from '../hooks/useCategories'
import { AddCategoryProductsDialog } from '../components/categories/AddCategoryProductsDialog'
import { EditCategoryDialog } from '../components/categories/EditCategoryDialog'
import { StoreMembershipProductRow } from '../components/store/StoreMembershipProductRow'
import { ProductSearchInput } from '../components/store/ProductSearchInput'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { cn } from '@/lib/utils'

const CategoryDetailSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const location = useLocation()
  const { slug = '', categoryId = '' } = useParams<{
    slug: string
    categoryId: string
  }>()
  const siteId = site.siteId

  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300)
  const [addOpen, setAddOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const [pendingSync, setPendingSync] = useState<{
    productIdsToAdd: string[]
    productIdsToRemove: string[]
  } | null>(null)
  const [productToRemove, setProductToRemove] = useState<CollectionProduct | null>(null)

  useEffect(() => {
    const state = location.state as CategoryProductsLocationState | null
    if (!state?.openAddProducts) return

    setAddOpen(true)
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.pathname, location.state, navigate])

  const {
    data: category,
    isPending: categoryPending,
    isError: categoryError,
    error: categoryErr,
  } = useCategory(siteId, categoryId)

  const {
    data: productsData,
    isPending: productsPending,
    isFetching: productsFetching,
    isError: productsError,
    error: productsErr,
    refetch: refetchProducts,
  } = useCategoryProducts(siteId, categoryId, {
    search: debouncedSearch,
    page: 1,
    limit: CATEGORY_PRODUCTS_LIST_LIMIT,
  })

  const { data: dialogProductsData } = useCategoryProducts(
    siteId,
    categoryId,
    { page: 1, limit: CATEGORY_PRODUCTS_LIST_LIMIT },
    addOpen,
  )

  const syncMutation = useSyncCategoryProducts(siteId, categoryId)
  const removeMutation = useRemoveCategoryProduct(siteId, categoryId)
  const deleteMutation = useDeleteCategory(siteId)

  usePageTitle(
    category ? `${category.title} · Categories · ${site.name}` : `Category · ${site.name}`,
  )

  const categoryProductIds = useMemo(
    () => new Set((dialogProductsData?.products ?? []).map((p) => p._id)),
    [dialogProductsData?.products],
  )

  if (categoryPending || productsPending) {
    return <ScreenLoader label="Loading category" />
  }

  if (categoryError || !category) {
    return (
      <ErrorState
        title="Couldn't load category"
        description={categoriesErrorMessage(
          categoryErr,
          'This category may have been removed.',
        )}
        retryLabel="Back to categories"
        onRetry={() => navigate(siteCategoriesPath(slug))}
      />
    )
  }

  if (productsError) {
    return (
      <ErrorState
        title="Couldn't load products"
        description={categoriesErrorMessage(
          productsErr,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetchProducts()}
      />
    )
  }

  const products = productsData.products
  const totalCount = productsData.pagination.totalCount
  const bannerUrl = category.bannerImage
    ? getSiteAssetUrl(siteId, category.bannerImage)
    : null

  const runSync = async (payload: {
    productIdsToAdd: string[]
    productIdsToRemove: string[]
  }) => {
    try {
      await syncMutation.mutateAsync(payload)
      const added = payload.productIdsToAdd.length
      const removed = payload.productIdsToRemove.length
      if (added && removed) {
        toast.success(`Updated products (${added} added, ${removed} removed)`)
      } else if (added) {
        toast.success(`Added ${added} product${added === 1 ? '' : 's'}`)
      } else {
        toast.success(`Removed ${removed} product${removed === 1 ? '' : 's'}`)
      }
      setAddOpen(false)
      setPendingSync(null)
      setRemoveConfirmOpen(false)
    } catch (error) {
      toast.error(categoriesErrorMessage(error, 'Failed to update products'))
    }
  }

  const handleConfirmSelection = (selectedIds: string[]) => {
    const selected = new Set(selectedIds)
    const productIdsToAdd = selectedIds.filter((id) => !categoryProductIds.has(id))
    const productIdsToRemove = Array.from(categoryProductIds).filter(
      (id) => !selected.has(id),
    )

    if (productIdsToAdd.length === 0 && productIdsToRemove.length === 0) {
      setAddOpen(false)
      return
    }

    const payload = { productIdsToAdd, productIdsToRemove }
    if (productIdsToRemove.length > 0) {
      setPendingSync(payload)
      setRemoveConfirmOpen(true)
      return
    }

    void runSync(payload)
  }

  const handleRemove = async () => {
    if (!productToRemove) return
    try {
      await removeMutation.mutateAsync(productToRemove._id)
      toast.success(`Removed ${productToRemove.name}`)
      setProductToRemove(null)
    } catch (error) {
      toast.error(categoriesErrorMessage(error, 'Failed to remove product'))
    }
  }

  const handleDelete = async () => {
    try {
      await deleteMutation.mutateAsync(categoryId)
      toast.success('Category deleted')
      navigate(siteCategoriesPath(slug))
    } catch (error) {
      toast.error(categoriesErrorMessage(error, 'Failed to delete category'))
      setDeleteOpen(false)
    }
  }

  return (
    <>
      <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
        <AppBreadcrumbs
          items={[
            { label: 'Categories', href: siteCategoriesPath(slug) },
            { label: category.title },
          ]}
        />

        <PageHeader
          title={category.title}
          description={
            category.subtitle?.trim() ||
            'Manage products in this category.'
          }
          className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" className="gap-1.5" onClick={() => setAddOpen(true)}>
                <PlusIcon className="size-4" aria-hidden="true" />
                <span className="md:hidden">Add</span>
                <span className="hidden md:inline">Add/Remove products</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className="hidden gap-1.5 sm:inline-flex"
                onClick={() => setEditOpen(true)}
              >
                <PencilIcon className="size-4" aria-hidden="true" />
                Edit
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="More category actions"
                  >
                    <MoreVerticalIcon className="size-4" aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[140px]">
                  <DropdownMenuItem
                    onClick={() => setEditOpen(true)}
                    className="gap-2 sm:hidden"
                  >
                    <PencilIcon className="size-4" aria-hidden="true" />
                    Edit
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setDeleteOpen(true)}
                    className="gap-2 text-destructive focus:text-destructive"
                  >
                    <Trash2Icon className="size-4" aria-hidden="true" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          }
        />

        <div className="grid gap-6 lg:grid-cols-[2fr_5fr] lg:items-start lg:gap-8">
          <div className="min-w-0">
            {bannerUrl ? (
              <div className="overflow-hidden rounded-xl border border-border bg-muted/30">
                <img
                  src={bannerUrl}
                  alt=""
                  className="aspect-[2.4/1] w-full object-cover lg:aspect-square"
                />
              </div>
            ) : (
              <div className="flex aspect-[2.4/1] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/30 lg:aspect-square">
                <ImageIcon className="size-8 text-muted-foreground/50" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">No banner image</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setEditOpen(true)}
                >
                  Add image
                </Button>
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            <section className="rounded-xl border border-border bg-card p-4 shadow-sm">
              <ProductSearchInput
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search products in this category..."
                aria-label="Search products in category"
                className="w-full sm:max-w-sm"
              />
            </section>

            <p className="text-xs text-muted-foreground">
              {formatProductCountLabel(totalCount)} in category
            </p>

            <div className={cn(productsFetching && 'opacity-60')}>
              {products.length === 0 ? (
                <EmptyState
                  icon={PackageIcon}
                  title={debouncedSearch ? 'No matching products' : 'No products yet'}
                  description={
                    debouncedSearch
                      ? 'Try a different search term.'
                      : 'Add products from your catalog to this category.'
                  }
                  action={
                    !debouncedSearch ? (
                      <Button
                        type="button"
                        className="gap-1.5"
                        onClick={() => setAddOpen(true)}
                      >
                        <PlusIcon className="size-4" aria-hidden="true" />
                        Add products
                      </Button>
                    ) : undefined
                  }
                />
              ) : (
                <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
                  <ul className="divide-y divide-border">
                    {products.map((product) => (
                      <StoreMembershipProductRow
                        key={product._id}
                        siteId={siteId}
                        product={product}
                        removing={
                          removeMutation.isPending && productToRemove?._id === product._id
                        }
                        onRemove={() => setProductToRemove(product)}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>

      <EditCategoryDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        siteId={siteId}
        category={category}
      />

      <AddCategoryProductsDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        siteId={siteId}
        existingProductIds={categoryProductIds}
        confirming={syncMutation.isPending}
        onConfirm={handleConfirmSelection}
      />

      <ConfirmDialog
        open={productToRemove != null}
        onOpenChange={(open) => {
          if (!open) setProductToRemove(null)
        }}
        title="Remove product"
        description={
          productToRemove
            ? `Remove "${productToRemove.name}" from this category?`
            : undefined
        }
        confirmLabel="Remove"
        variant="destructive"
        loading={removeMutation.isPending}
        onConfirm={() => void handleRemove()}
      />

      <ConfirmDialog
        open={removeConfirmOpen}
        onOpenChange={(open) => {
          setRemoveConfirmOpen(open)
          if (!open) setPendingSync(null)
        }}
        title="Remove Products"
        description={
          pendingSync
            ? `Remove ${pendingSync.productIdsToRemove.length} product${
                pendingSync.productIdsToRemove.length === 1 ? '' : 's'
              } from this category?`
            : 'Remove selected products from this category?'
        }
        confirmLabel="Remove"
        variant="destructive"
        loading={syncMutation.isPending}
        onConfirm={() => {
          if (pendingSync) void runSync(pendingSync)
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete category"
        description="Are you sure you want to delete this category? This action cannot be undone."
        confirmLabel="Delete"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => void handleDelete()}
      />
    </>
  )
}

export default CategoryDetailSection

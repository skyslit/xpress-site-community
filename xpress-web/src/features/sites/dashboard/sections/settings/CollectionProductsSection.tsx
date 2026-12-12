import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { PackageIcon, PlusIcon } from 'lucide-react'
import { toast } from 'sonner'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { collectionsErrorMessage } from '@/features/sites/api/collections.messages'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import {
  useAddCollectionProduct,
  useCollection,
  useCollectionProducts,
  useRemoveCollectionProduct,
} from '../../hooks/useCollections'
import { StoreMembershipProductRow } from '../../components/store/StoreMembershipProductRow'
import { ProductSearchInput } from '../../components/store/ProductSearchInput'
import { AddCollectionProductsDialog } from '../../components/settings/collections/AddCollectionProductsDialog'
import {
  formatProductCountLabel,
  type CollectionProduct,
} from '@/features/sites/lib/collections'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { cn } from '@/lib/utils'

const CollectionProductsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '', collectionId = '' } = useParams<{
    slug: string
    collectionId: string
  }>()
  const siteId = site.siteId

  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300)
  const [addOpen, setAddOpen] = useState(false)
  const [addingProductId, setAddingProductId] = useState<string | null>(null)
  const [removingProductId, setRemovingProductId] = useState<string | null>(
    null,
  )

  const {
    data: collection,
    isPending: collectionPending,
    isError: collectionError,
    error: collectionErr,
  } = useCollection(siteId, collectionId)

  const {
    data: productsData,
    isPending: productsPending,
    isFetching: productsFetching,
    isError: productsError,
    error: productsErr,
    refetch: refetchProducts,
  } = useCollectionProducts(siteId, collectionId, {
    search: debouncedSearch,
    page: 1,
    limit: 100,
  })

  // Full membership list for the add dialog — fetched only while open
  const { data: membersData } = useCollectionProducts(
    siteId,
    collectionId,
    { page: 1, limit: 500 },
    addOpen,
  )

  const addMutation = useAddCollectionProduct(siteId, collectionId)
  const removeMutation = useRemoveCollectionProduct(siteId, collectionId)

  usePageTitle(
    collection
      ? `${collection.title} · Products · ${site.name}`
      : `Collection products · ${site.name}`,
  )

  const products = productsData?.products ?? []
  const totalCount = productsData?.pagination.totalCount ?? products.length
  const collectionProductIds = useMemo(
    () => new Set((membersData?.products ?? []).map((p) => p._id)),
    [membersData?.products],
  )

  if (collectionPending || productsPending) {
    return <ScreenLoader label="Loading collection products" />
  }

  if (collectionError || !collection) {
    return (
      <ErrorState
        title="Couldn't load collection"
        description={collectionsErrorMessage(
          collectionErr,
          'This collection may have been removed.',
        )}
        retryLabel="Back to collections"
        onRetry={() => navigate(siteSettingsPath(slug, 'collections'))}
      />
    )
  }

  if (productsError) {
    return (
      <ErrorState
        title="Couldn't load products"
        description={collectionsErrorMessage(
          productsErr,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetchProducts()}
      />
    )
  }

  const handleAdd = async (product: CollectionProduct) => {
    setAddingProductId(product._id)
    try {
      await addMutation.mutateAsync(product._id)
      toast.success(`Added ${product.name}`)
    } catch (error) {
      toast.error(collectionsErrorMessage(error, 'Failed to add product'))
    } finally {
      setAddingProductId(null)
    }
  }

  const handleRemove = async (product: CollectionProduct) => {
    setRemovingProductId(product._id)
    try {
      await removeMutation.mutateAsync(product._id)
      toast.success(`Removed ${product.name}`)
    } catch (error) {
      toast.error(collectionsErrorMessage(error, 'Failed to remove product'))
    } finally {
      setRemovingProductId(null)
    }
  }

  return (
    <>
      <div className="page-muted">
        <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
          <AppBreadcrumbs
            items={[
              { label: 'Settings', href: siteSettingsPath(slug) },
              {
                label: 'Collections',
                href: siteSettingsPath(slug, 'collections'),
              },
              {
                label: collection.title,
                href: siteSettingsPath(slug, `collections/${collection._id}`),
              },
              { label: 'Products' },
            ]}
          />

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                {collection.title}
              </h1>
              <p className="text-sm text-black max-lg:hidden dark:text-foreground">
                Manage which products belong to this collection.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="action"
                className="gap-1.5"
                onClick={() => setAddOpen(true)}
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                Add products
              </Button>
            </div>
          </div>
          <section className="space-y-3">
            <ProductSearchInput
              value={searchQuery}
              onChange={setSearchQuery}
              placeholder="Search products in this collection..."
              aria-label="Search products in collection"
            />
            <p className="text-xs text-muted-foreground">
              {formatProductCountLabel(totalCount)} in collection
            </p>
          </section>

          <div className={cn(productsFetching && 'opacity-60')}>
            {products.length === 0 ? (
              <EmptyState
                icon={PackageIcon}
                title={
                  debouncedSearch ? 'No matching products' : 'No products yet'
                }
                description={
                  debouncedSearch
                    ? 'Try a different search term.'
                    : 'Add products from your catalog to this collection.'
                }
                action={
                  !debouncedSearch ? (
                    <Button
                      type="button"
                      variant="action"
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
                      removing={removingProductId === product._id}
                      onRemove={() => void handleRemove(product)}
                    />
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      </div>

      <AddCollectionProductsDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        siteId={siteId}
        existingProductIds={collectionProductIds}
        addingProductId={addingProductId}
        onAdd={(product) => void handleAdd(product)}
      />
    </>
  )
}

export default CollectionProductsSection

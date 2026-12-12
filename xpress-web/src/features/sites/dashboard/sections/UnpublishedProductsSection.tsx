import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArchiveIcon, Loader2Icon, SearchIcon } from 'lucide-react'
import { siteProductDetailPath } from '@/app/router/paths'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { ListPagination } from '@/components/common/ListPagination'
import { Checkbox } from '@/components/ui/checkbox'
import { productsErrorMessage } from '@/features/sites/api/products.messages'
import { cn } from '@/lib/utils'
import { ProductCard } from '../components/products/ProductCard'
import { useProductsListingCommandBar } from '../components/products/ProductsListingHeaderContext'
import { ProductsTable } from '../components/products/ProductsTable'
import { ProductsViewSwitcher, type ProductsView } from '../components/products/ProductsViewSwitcher'
import { usePageSelection } from '../hooks/usePageSelection'
import { useProductBulkActions } from '../hooks/useProductBulkActions'
import { useProductsListQuery } from '../hooks/useProductsListUrlState'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import { useUnpublishedProducts } from '../hooks/useProducts'
import { toBulkProduct } from '../lib/product-bulk'

export const UnpublishedProductsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId
  const [view, setView] = useState<ProductsView>('table')

  const { search, page, setPage } = useProductsListQuery()

  const { data, isPending, isError, error, refetch, isFetching, isPlaceholderData } =
    useUnpublishedProducts(siteId, {
      search,
      page,
    })

  const products = useMemo(() => data?.products ?? [], [data?.products])
  const pagination = data?.pagination
  const isSearching = Boolean(search)
  const totalCount = pagination?.totalCount ?? 0
  const pageIds = useMemo(() => products.map((product) => product._id), [products])
  const recordsById = useMemo(
    () => new Map(products.map((product) => [product._id, toBulkProduct(product)])),
    [products],
  )
  const selection = usePageSelection({
    itemIds: pageIds,
    resetKey: `${siteId}:unpublished`,
    recordsById,
  })
  const openProduct = (productId: string) =>
    navigate(siteProductDetailPath(slug, productId, true))
  const productHref = (productId: string) => siteProductDetailPath(slug, productId, true)
  const bulk = useProductBulkActions({
    siteId,
    slug,
    unpublished: true,
    selectedProducts: selection.selectedItems,
    pageSelectedCount: selection.pageSelectedCount,
    showPublish: true,
    showExport: true,
    onClearSelection: selection.clearSelection,
    onRetainSelection: selection.retainIds,
    onSelectAllPage: () => selection.setAllOnPage(true),
    barPlacement: 'header',
  })
  const listingBar = useProductsListingCommandBar(bulk.bar)

  useEffect(() => {
    const totalPages = pagination?.totalPages
    if (totalPages == null || page <= totalPages) return
    setPage(totalPages)
  }, [page, pagination?.totalPages, setPage])

  if (isPending) {
    return (
      <div role="status" aria-live="polite" className="flex justify-center py-16">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
        <span className="sr-only">Loading unpublished products</span>
      </div>
    )
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load unpublished products"
        description={productsErrorMessage(error, 'Failed to load unpublished products. Try again.')}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {products.length > 0 ? (
            <Checkbox
              className={view === 'table' ? 'lg:hidden' : undefined}
              checked={selection.headerChecked}
              disabled={bulk.processing || isPlaceholderData}
              aria-label="Select all on this page"
              onCheckedChange={(value) => selection.setAllOnPage(value === true)}
            />
          ) : null}
          <h2 className="min-w-0 flex-1 font-inter text-base font-medium text-foreground">
            {isSearching ? 'Search results' : 'Unpublished Products'} ({totalCount})
          </h2>
        </div>
        <ProductsViewSwitcher view={view} onChange={setView} />
      </div>

      {listingBar}
      {bulk.dialogs}

      {products.length === 0 ? (
        <EmptyState
          icon={isSearching ? SearchIcon : ArchiveIcon}
          title={isSearching ? 'No products found' : 'No unpublished products'}
          description={
            isSearching
              ? `No unpublished products match “${search}”.`
              : 'Products you unpublish will appear here.'
          }
        />
      ) : (
        <>
          <div
            className={cn(
              'grid grid-cols-2 gap-x-1 gap-y-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4',
              view === 'table' && 'lg:hidden',
              isFetching && 'opacity-60',
            )}
          >
            {products.map((product) => (
              <ProductCard
                key={product._id}
                product={product}
                siteId={siteId}
                href={productHref(product._id)}
                selected={selection.selectedIds.has(product._id)}
                selectionDisabled={bulk.processing || isPlaceholderData}
                onSelect={(modifiers) => selection.select(product._id, modifiers)}
                onToggleSelect={(shiftKey) => selection.toggle(product._id, shiftKey)}
                onOpen={() => openProduct(product._id)}
              />
            ))}
          </div>
          {view === 'table' ? (
            <div className={cn('hidden lg:block', isFetching && 'opacity-60')}>
              <ProductsTable
                products={products}
                siteId={siteId}
                productHref={productHref}
                selectedIds={selection.selectedIds}
                headerChecked={selection.headerChecked}
                selectionDisabled={bulk.processing || isPlaceholderData}
                onSelect={selection.select}
                onToggleSelect={selection.toggle}
                onToggleSelectAll={selection.setAllOnPage}
                onOpenProduct={openProduct}
              />
            </div>
          ) : null}

          {pagination && pagination.totalPages > 1 ? (
            <ListPagination
              className="pt-2"
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
              disabled={isFetching || bulk.processing}
              hasPrevPage={pagination.hasPrevPage}
              hasNextPage={pagination.hasNextPage}
            />
          ) : null}
        </>
      )}
    </div>
  )
}

export default UnpublishedProductsSection

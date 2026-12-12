import { useState } from 'react'
import { Outlet, useMatch, useNavigate, useOutletContext, useParams } from 'react-router-dom'
import { FileDownIcon, FileUpIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteProductsImportPath, siteProductsPath } from '@/app/router/paths'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import {
  ProductsExportProvider,
  useProductsExportContext,
} from '../components/products/ProductsExportContext'
import { ProductsListingHeaderProvider } from '../components/products/ProductsListingHeaderContext'
import { ProductsListTabs } from '../components/products/ProductsListTabs'
import { useProductsListUrlState } from '../hooks/useProductsListUrlState'
import { type SiteDashboardContext } from '../hooks/useSiteDashboardContext'

const ProductsListingSearch = ({ unpublished }: { unpublished: boolean }) => {
  const { draftSearch, setDraftSearch, clearSearch } = useProductsListUrlState()

  return (
    <div className="relative">
      <SearchIcon
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        value={draftSearch}
        onChange={(e) => setDraftSearch(e.target.value)}
        placeholder={unpublished ? 'Search unpublished products…' : 'Search products…'}
        className={cn(
          'truncate pl-9 placeholder:truncate',
          draftSearch ? 'pr-9' : 'max-sm:pr-3 sm:pr-9',
        )}
        aria-label={unpublished ? 'Search unpublished products' : 'Search products'}
        autoCapitalize="off"
        autoCorrect="off"
      />
      {draftSearch ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={clearSearch}
          className="absolute top-1/2 right-1.5 -translate-y-1/2"
          aria-label="Clear search"
        >
          <XIcon className="size-4" aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  )
}

const ProductsLayoutHeaderActions = ({
  slug,
  commandBarSlotRef,
}: {
  slug: string
  commandBarSlotRef: (node: HTMLDivElement | null) => void
}) => {
  const navigate = useNavigate()
  const { exporting, progressLabel, exportAll } = useProductsExportContext()

  return (
    <div className="flex min-w-0 items-center justify-end gap-2">
      <div
        ref={commandBarSlotRef}
        data-products-command=""
        className="min-w-0 empty:hidden"
      />
      <div className="flex items-center gap-2 [[data-products-command]:not(:empty)+&]:hidden">
        {progressLabel ? (
          <span
            className="hidden font-inter text-sm text-muted-foreground sm:inline"
            aria-live="polite"
          >
            {progressLabel}
          </span>
        ) : null}
        <Button
          type="button"
          variant="outline"
          onClick={() => exportAll()}
          disabled={exporting}
          aria-label="Export products"
        >
          <FileUpIcon aria-hidden="true" />
          Export
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(siteProductsImportPath(slug))}
          disabled={exporting}
          aria-label="Import products"
        >
          <FileDownIcon aria-hidden="true" />
          Import
        </Button>
        <Button
          type="button"
          onClick={() => navigate(siteProductsPath(slug, 'new'))}
          aria-label="Add Product"
        >
          <PlusIcon aria-hidden="true" />
          Add<span className="hidden sm:inline"> Product</span>
        </Button>
      </div>
    </div>
  )
}

const ProductsLayout = () => {
  const context = useOutletContext<SiteDashboardContext>()
  const { site } = context
  const { slug = '' } = useParams<{ slug: string }>()
  const unpublished = Boolean(useMatch('/:slug/products/unpublished'))
  const [commandBarSlot, setCommandBarSlot] = useState<HTMLDivElement | null>(null)

  usePageTitle(`Products · ${site.name}`)

  return (
    <ProductsExportProvider
      siteId={site.siteId}
      source={unpublished ? 'unpublished' : 'published'}
    >
      <ProductsListingHeaderProvider value={commandBarSlot}>
        <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
          <PageHeader
            title="Products"
            description="Manage your product catalog."
            className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
            actions={
              <ProductsLayoutHeaderActions
                slug={slug}
                commandBarSlotRef={setCommandBarSlot}
              />
            }
          />

          <ProductsListingSearch
            key={unpublished ? 'unpublished' : 'all'}
            unpublished={unpublished}
          />
          <ProductsListTabs slug={slug} unpublished={unpublished} />
          <Outlet context={context} />
        </div>
      </ProductsListingHeaderProvider>
    </ProductsExportProvider>
  )
}

export default ProductsLayout

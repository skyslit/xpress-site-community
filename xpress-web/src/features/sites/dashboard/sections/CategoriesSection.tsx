import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { LayoutGridIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteCategoriesPath } from '@/app/router/paths'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { categoriesErrorMessage } from '@/features/sites/api/categories.messages'
import { cn } from '@/lib/utils'
import { StoreProductGroupListCard } from '../components/store/StoreProductGroupListCard'
import { useCategories } from '../hooks/useCategories'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'

export const CategoriesSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const siteId = site.siteId

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300)

  const { data, isPending, isError, error, refetch, isFetching } = useCategories(siteId, {
    search: debouncedSearch,
    page: 1,
    limit: 100,
  })

  usePageTitle(`Categories · ${site.name}`)

  const categories = data?.categories ?? []
  const isSearching = Boolean(debouncedSearch)
  const totalCount = data?.pagination.totalCount ?? 0

  const clearSearch = () => {
    setSearchQuery('')
    setSearchOpen(false)
  }

  if (isPending) {
    return <ScreenLoader label="Loading categories" />
  }

  if (isError && !data) {
    return (
      <ErrorState
        title="Couldn't load categories"
        description={categoriesErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      {searchOpen ? (
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search categories by name…"
              className="pl-9 pr-9"
              aria-label="Search categories"
              autoCapitalize="off"
              autoCorrect="off"
              autoFocus
            />
            {searchQuery ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setSearchQuery('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2"
                aria-label="Clear search text"
              >
                <XIcon className="size-4" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            onClick={clearSearch}
          >
            Cancel
          </Button>
        </div>
      ) : (
        <PageHeader
          title="Categories"
          description="Organize products into categories for your storefront."
          actions={
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Search categories"
                onClick={() => setSearchOpen(true)}
              >
                <SearchIcon aria-hidden="true" />
              </Button>
              <Button
                type="button"
                className="gap-1.5"
                onClick={() => navigate(siteCategoriesPath(slug, 'new'))}
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                Create
              </Button>
            </div>
          }
        />
      )}

      <h2 className="text-base font-semibold text-foreground">
        All Categories{' '}
        <span className="font-normal text-muted-foreground">({totalCount})</span>
      </h2>

      {categories.length === 0 ? (
        <EmptyState
          icon={isSearching ? SearchIcon : LayoutGridIcon}
          title={isSearching ? 'No categories found' : 'No categories'}
          description={
            isSearching
              ? `No categories match "${debouncedSearch}".`
              : 'Create your first category to get started.'
          }
          action={
            !isSearching ? (
              <Button
                type="button"
                className="gap-1.5"
                onClick={() => navigate(siteCategoriesPath(slug, 'new'))}
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                Create category
              </Button>
            ) : undefined
          }
        />
      ) : (
        <section className={cn('space-y-3', isFetching && 'opacity-60')}>
          {categories.map((category) => (
            <StoreProductGroupListCard
              key={category._id}
              item={category}
              siteId={siteId}
              onClick={() => navigate(siteCategoriesPath(slug, category._id))}
              onManageProducts={() =>
                navigate(siteCategoriesPath(slug, category._id), {
                  state: { openAddProducts: true },
                })
              }
            />
          ))}
        </section>
      )}
    </div>
  )
}

export default CategoriesSection

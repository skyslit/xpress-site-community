import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { FolderIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteSettingsPath } from '@/app/router/paths'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { collectionsErrorMessage } from '@/features/sites/api/collections.messages'
import { cn } from '@/lib/utils'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { useCollections } from '../../hooks/useCollections'
import { StoreProductGroupListCard } from '../../components/store/StoreProductGroupListCard'

const CollectionsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const { slug = '' } = useParams<{ slug: string }>()
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(searchQuery.trim(), 300)

  const siteId = site.siteId
  const { data, isPending, isError, error, refetch, isFetching } = useCollections(siteId, {
    search: debouncedSearch,
    page: 1,
    limit: 100,
  })

  usePageTitle(`Collections · ${site.name}`)

  if (isPending) {
    return <ScreenLoader label="Loading collections" />
  }

  if (isError && !data) {
    return (
      <ErrorState
        title="Couldn't load collections"
        description={collectionsErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  const collections = data?.collections ?? []
  const totalCount = data?.pagination.totalCount ?? 0
  const isSearching = Boolean(debouncedSearch)

  return (
    <div className="page-muted">
      <div className="page-width flex flex-col space-y-6 pt-4 max-md:space-y-4">
        <AppBreadcrumbs
          items={[
            { label: 'Settings', href: siteSettingsPath(slug) },
            { label: 'Collections' },
          ]}
        />

        <PageHeader
          title="Collections"
          description="Organize products into curated collections for your storefront."
          className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
          actions={
            <Button
              type="button"
              className="gap-1.5"
              onClick={() =>
                navigate(siteSettingsPath(slug, 'collections/new'))
              }
            >
              <PlusIcon className="size-4" aria-hidden="true" />
              Create
            </Button>
          }
        />

        <section className="space-y-3">
          <div className="relative">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search collections..."
              className="pr-9 pl-9"
              aria-label="Search collections"
              autoCapitalize="off"
              autoCorrect="off"
            />
            {searchQuery ? (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-1/2 right-1.5 -translate-y-1/2"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
              >
                <XIcon className="size-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </section>

        <h2 className="text-base font-semibold text-foreground">
          All Collections{' '}
          <span className="font-normal text-muted-foreground">({totalCount})</span>
        </h2>

        {collections.length === 0 ? (
          <EmptyState
            icon={FolderIcon}
            title="No collections found"
            description={
              isSearching
                ? 'Try adjusting your search terms.'
                : 'Create your first collection to get started.'
            }
            action={
              !isSearching ? (
                <Button
                  type="button"
                  className="gap-1.5"
                  onClick={() =>
                    navigate(siteSettingsPath(slug, 'collections/new'))
                  }
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Create collection
                </Button>
              ) : undefined
            }
          />
        ) : (
          <section className={cn('space-y-3', isFetching && 'opacity-60')}>
            {collections.map((collection) => (
              <StoreProductGroupListCard
                key={collection._id}
                item={collection}
                siteId={siteId}
                onClick={() =>
                  navigate(
                    siteSettingsPath(slug, `collections/${collection._id}`),
                  )
                }
                onManageProducts={() =>
                  navigate(
                    siteSettingsPath(
                      slug,
                      `collections/${collection._id}/products`,
                    ),
                  )
                }
              />
            ))}
          </section>
        )}
      </div>
    </div>
  )
}

export default CollectionsSection

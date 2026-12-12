import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCwIcon, SearchIcon, XIcon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteAbandonedCartDetailPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ListPagination } from '@/components/common/ListPagination'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/http/errors'
import { cn } from '@/lib/utils'
import { AbandonedCartsList } from '../components/abandoned-carts/AbandonedCartsList'
import { useAbandonedCarts } from '../hooks/useAbandonedCarts'
import { useListUrlState } from '../hooks/useListUrlState'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'

export const AbandonedCartsSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const siteId = site.siteId
  const siteSlug = site.slug ?? ''

  const {
    search,
    page,
    draftSearch,
    setDraftSearch,
    setPage,
    clearSearch,
  } = useListUrlState<'all'>({
    parseFilter: () => 'all',
    isDefaultFilter: () => true,
  })

  const cartsQuery = useAbandonedCarts(siteId, { search, page })
  const { isPending, isError, error, refetch, isFetching } = cartsQuery
  const [isRefreshing, setIsRefreshing] = useState(false)

  usePageTitle(`Abandoned Carts · ${site.name}`)

  const carts = cartsQuery.data?.carts ?? []
  const pagination = cartsQuery.data?.pagination

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await refetch()
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    const totalPages = pagination?.totalPages
    if (totalPages == null || page <= totalPages) return
    setPage(totalPages)
  }, [page, pagination?.totalPages, setPage])

  if (isPending) {
    return <ScreenLoader label="Loading abandoned carts" />
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load abandoned carts"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <PageHeader
        title="Abandoned Carts"
        description="Shoppers who left items in checkout without placing an order."
        className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
        actions={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
            aria-label={isRefreshing ? 'Refreshing abandoned carts' : 'Refresh abandoned carts'}
            aria-busy={isRefreshing}
          >
            <RefreshCwIcon
              className={cn('size-4', isRefreshing && 'animate-spin')}
              aria-hidden="true"
            />
          </Button>
        }
      />

      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={draftSearch}
          onChange={(e) => setDraftSearch(e.target.value)}
          placeholder="Search by name, email, or phone..."
          className={cn(
            'truncate pl-9 placeholder:truncate',
            draftSearch ? 'pr-9' : 'max-sm:pr-3 sm:pr-9',
          )}
          aria-label="Search abandoned carts"
          autoCapitalize="off"
          autoCorrect="off"
        />
        {draftSearch ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={clearSearch}
            className="absolute right-1.5 top-1/2 -translate-y-1/2"
            aria-label="Clear search"
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <div className={cn(isFetching && 'opacity-60')}>
        <AbandonedCartsList
          carts={carts}
          emptyMessage={
            search
              ? 'No abandoned carts match your search.'
              : 'Carts appear here after 30 minutes of inactivity when the shopper left contact details.'
          }
          onCartClick={(cartId) =>
            navigate(siteAbandonedCartDetailPath(siteSlug, cartId))
          }
        />
      </div>

      {pagination && pagination.totalPages > 1 ? (
        <ListPagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          disabled={isFetching}
          className="pt-6"
        />
      ) : null}
    </div>
  )
}

export default AbandonedCartsSection

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PlusIcon, RefreshCwIcon, SearchIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { usePageTitle } from '@/app/router/usePageTitle'
import { siteNewOrderPath, siteOrderDetailPath } from '@/app/router/paths'
import { ErrorState } from '@/components/common/ErrorState'
import { ListPagination } from '@/components/common/ListPagination'
import { PageHeader } from '@/components/common/PageHeader'
import { ScreenLoader } from '@/components/common/ScreenLoader'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { apiErrorMessage } from '@/lib/http/errors'
import { cn } from '@/lib/utils'
import { OrdersTable } from '../components/orders/OrdersTable'
import { useOrderBulkActions } from '../hooks/useOrderBulkActions'
import { useOrders, useOrderCounts } from '../hooks/useOrders'
import { useListUrlState } from '../hooks/useListUrlState'
import { usePageSelection } from '../hooks/usePageSelection'
import { useSiteDashboardContext } from '../hooks/useSiteDashboardContext'
import {
  ORDER_BULK_MAX_SELECTION,
  toBulkOrder,
  type BulkOrder,
} from '../lib/order-bulk'
import {
  getOrderFilterCount,
  ORDERS_EMPTY_MESSAGES,
} from '../lib/orders-list'
import type { OrderFilter } from '../lib/store-dashboard.types'
import {
  isOrderFilter,
  ORDER_FILTER_LABELS,
  ORDER_LIST_FILTERS,
} from '../lib/store-dashboard.utils'

const maxOrdersSelectionToast = () =>
  toast.error(`You can select at most ${ORDER_BULK_MAX_SELECTION} orders at a time.`)

export const OrdersSection = () => {
  const { site } = useSiteDashboardContext()
  const navigate = useNavigate()
  const siteId = site.siteId
  const siteSlug = site.slug ?? ''

  const {
    filter,
    search,
    page,
    draftSearch,
    setDraftSearch,
    setFilter,
    setPage,
    clearSearch,
  } = useListUrlState<OrderFilter>({
    parseFilter: (raw) =>
      raw !== null && isOrderFilter(raw) ? raw : 'all',
    isDefaultFilter: (value) => value === 'all',
  })

  const ordersQuery = useOrders(siteId, { filter, search, page })
  const countsQuery = useOrderCounts(siteId)

  const { isPending, isError, error, refetch, isFetching, isPlaceholderData } = ordersQuery
  const { refetch: refetchCounts } = countsQuery
  const [isRefreshing, setIsRefreshing] = useState(false)

  usePageTitle(`Orders · ${site.name}`)

  const orders = ordersQuery.data?.orders ?? []
  const counts = countsQuery.data?.counts
  const pagination = ordersQuery.data?.pagination

  const pageIds = useMemo(() => orders.map((order) => order._id), [orders])
  const recordsById = useMemo(() => {
    const map = new Map<string, BulkOrder>()
    for (const order of orders) {
      map.set(order._id, toBulkOrder(order))
    }
    return map
  }, [orders])

  const selection = usePageSelection<BulkOrder>({
    itemIds: pageIds,
    // Match products: only site change resets. Filter / search / page keep selection.
    resetKey: siteId,
    recordsById,
    maxSelection: ORDER_BULK_MAX_SELECTION,
    onMaxSelectionReached: maxOrdersSelectionToast,
  })

  const bulk = useOrderBulkActions({
    siteId,
    selectedOrders: selection.selectedItems,
    pageSelectedCount: selection.pageSelectedCount,
    onClearSelection: selection.clearSelection,
    onRetainSelection: selection.retainIds,
    onSelectAllPage: () => selection.setAllOnPage(true),
  })

  const handleRefresh = async () => {
    setIsRefreshing(true)
    try {
      await Promise.all([refetch(), refetchCounts()])
    } finally {
      setIsRefreshing(false)
    }
  }

  useEffect(() => {
    const totalPages = pagination?.totalPages
    if (totalPages == null || page <= totalPages) return
    setPage(totalPages)
  }, [page, pagination?.totalPages, setPage])

  const handleFilterChange = (nextFilter: OrderFilter) => {
    if (nextFilter === filter) return
    if (search) clearSearch()
    setFilter(nextFilter)
  }

  if (isPending) {
    return <ScreenLoader label="Loading orders" />
  }

  if (isError) {
    return (
      <ErrorState
        title="Couldn't load orders"
        description={apiErrorMessage(
          error,
          'Check your connection and try again.',
        )}
        onRetry={() => void refetch()}
      />
    )
  }

  const selectionDisabled = bulk.processing || isPlaceholderData

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pt-4 sm:space-y-8 2xl:max-w-6xl">
      <PageHeader
        title="Orders"
        description="Manage and track customer orders."
        className="flex-row items-center justify-between [&_p]:text-black max-lg:[&_p]:hidden dark:[&_p]:text-foreground"
        actions={
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={handleRefresh}
              disabled={isRefreshing || bulk.processing}
              aria-label={isRefreshing ? 'Refreshing orders' : 'Refresh orders'}
              aria-busy={isRefreshing}
            >
              <RefreshCwIcon
                className={cn('size-4', isRefreshing && 'animate-spin')}
                aria-hidden="true"
              />
            </Button>
            <Button
              type="button"
              onClick={() => navigate(siteNewOrderPath(siteSlug))}
              disabled={bulk.processing}
            >
              <PlusIcon aria-hidden="true" />
              New Sale
            </Button>
          </>
        }
      />

      {bulk.bar}
      {bulk.dialogs}

      <div className="-mx-6 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex w-max items-center gap-[18px] px-6">
          {ORDER_LIST_FILTERS.map((filterKey) => {
            const selected = filter === filterKey
            const count = getOrderFilterCount(filterKey, counts)
            const showBadge = filterKey !== 'all' && count != null && count > 0

            return (
              <button
                key={filterKey}
                type="button"
                onClick={() => handleFilterChange(filterKey)}
                disabled={bulk.processing}
                className={cn(
                  'inline-flex min-w-[50px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 font-inter text-xs text-black sm:text-sm dark:text-foreground',
                  selected
                    ? 'border-[#F0F0F0] bg-[#F0F0F0] font-semibold dark:border-muted dark:bg-muted'
                    : 'border-[#EAEAEA] bg-transparent hover:bg-muted/40 dark:border-border',
                  bulk.processing && 'pointer-events-none opacity-60',
                )}
              >
                {ORDER_FILTER_LABELS[filterKey]}
                {showBadge ? (
                  <span
                    className={cn(
                      'ml-0.5 inline-flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 font-inter text-[10px] font-semibold leading-none text-black sm:h-6 sm:min-w-6 sm:px-1.5 sm:text-sm md:h-5 md:min-w-5 md:px-1 md:text-xs dark:text-foreground',
                      selected
                        ? 'bg-white dark:bg-background'
                        : 'bg-[#E5E5E5] dark:bg-muted',
                    )}
                  >
                    {count}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
      </div>

      <div className="relative">
        <SearchIcon
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={draftSearch}
          onChange={(e) => setDraftSearch(e.target.value)}
          placeholder="Search by order number, customer name, or email..."
          className={cn(
            'truncate pl-9 placeholder:truncate',
            draftSearch ? 'pr-9' : 'max-sm:pr-3 sm:pr-9',
          )}
          aria-label="Search orders"
          autoCapitalize="off"
          autoCorrect="off"
          disabled={bulk.processing}
        />
        {draftSearch ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={clearSearch}
            className="absolute right-1.5 top-1/2 -translate-y-1/2"
            aria-label="Clear search"
            disabled={bulk.processing}
          >
            <XIcon className="size-4" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {orders.length > 0 ? (
        <div className="flex items-center gap-2 lg:hidden">
          <Checkbox
            checked={selection.headerChecked}
            disabled={selectionDisabled}
            aria-label="Select all on this page"
            onCheckedChange={(value) => selection.setAllOnPage(value === true)}
          />
          <span className="font-inter text-sm text-muted-foreground">Select all on this page</span>
        </div>
      ) : null}

      <div className={cn(isFetching && !bulk.processing && 'opacity-60')}>
        <OrdersTable
          orders={orders}
          emptyMessage={ORDERS_EMPTY_MESSAGES[filter]}
          onOrderClick={(orderId) => navigate(siteOrderDetailPath(siteSlug, orderId))}
          selectedIds={selection.selectedIds}
          headerChecked={selection.headerChecked}
          selectionDisabled={selectionDisabled}
          onToggleSelect={selection.toggle}
          onToggleSelectAll={selection.setAllOnPage}
        />
      </div>

      {pagination && pagination.totalPages > 1 ? (
        <ListPagination
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          onPageChange={setPage}
          disabled={isFetching || bulk.processing}
          className="pt-6"
        />
      ) : null}
    </div>
  )
}

export default OrdersSection

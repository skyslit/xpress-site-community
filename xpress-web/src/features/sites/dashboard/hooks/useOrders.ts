import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchOrders, ORDERS_PAGE_SIZE } from '@/features/sites/api/store-orders.api'
import { queryKeys } from '@/lib/query/keys'
import type { OrderFilter } from '../lib/store-dashboard.types'
import { ordersFilterToApiParams } from '../lib/orders-list'

export type UseOrdersOptions = {
  filter: OrderFilter
  search: string
  page: number
}

export const useOrderCounts = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.storeOrders.counts(siteId ?? ''),
    queryFn: async () => {
      const data = await fetchOrders(siteId!, {
        page: 1,
        limit: 1,
        includeCounts: true,
      })
      if (!data.counts) throw new Error('Order counts missing from response')
      return { counts: data.counts }
    },
    enabled: Boolean(siteId),
    staleTime: 30_000,
  })

export const useOrders = (siteId: string | undefined, options: UseOrdersOptions) => {
  const { filter, search, page } = options

  return useQuery({
    queryKey: queryKeys.storeOrders.list(siteId ?? '', filter, search, page),
    queryFn: () =>
      fetchOrders(siteId!, {
        ...ordersFilterToApiParams(filter, search),
        page,
        limit: ORDERS_PAGE_SIZE,
      }),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
  })
}

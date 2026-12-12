import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { fetchAbandonedCart, fetchAbandonedCarts } from '@/features/sites/api/abandoned-carts.api'
import { queryKeys } from '@/lib/query/keys'

export const useAbandonedCarts = (
  siteId: string | undefined,
  options: { search: string; page: number },
) => {
  const { search, page } = options

  return useQuery({
    queryKey: queryKeys.abandonedCarts.list(siteId ?? '', search, page),
    queryFn: () =>
      fetchAbandonedCarts(siteId!, {
        search: search || undefined,
        page,
      }),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
  })
}

export const useAbandonedCart = (siteId: string | undefined, cartId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.abandonedCarts.detail(siteId ?? '', cartId ?? ''),
    queryFn: () => fetchAbandonedCart(siteId!, cartId!),
    enabled: Boolean(siteId && cartId),
  })

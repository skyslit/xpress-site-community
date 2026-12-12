import { useQuery } from '@tanstack/react-query'
import {
  fetchProductWhoViewed,
  type ProductWhoViewedMetric,
} from '@/features/sites/api/product-analytics.api'
import { queryKeys } from '@/lib/query/keys'

export const useProductWhoViewed = (
  siteId: string | undefined,
  productId: string | undefined,
  metric: ProductWhoViewedMetric | null,
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.products.whoViewed(siteId ?? '', productId ?? '', metric ?? ''),
    queryFn: () => fetchProductWhoViewed(siteId!, productId!, metric!),
    enabled: Boolean(siteId && productId && metric) && enabled,
  })

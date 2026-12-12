import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchPurchasedDomains } from '@/features/sites/api/domains.api'

export const usePurchasedDomains = (siteId: string) =>
  useQuery({
    queryKey: queryKeys.sites.purchasedDomains(siteId),
    queryFn: () => fetchPurchasedDomains(siteId),
  })

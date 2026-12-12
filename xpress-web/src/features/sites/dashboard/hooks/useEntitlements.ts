import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchEntitlements } from '@/features/sites/api/entitlement.api'

export const useEntitlements = () =>
  useQuery({
    queryKey: queryKeys.entitlements.catalog,
    queryFn: fetchEntitlements,
  })

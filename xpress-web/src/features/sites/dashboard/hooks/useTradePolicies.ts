import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchTradePolicies, updateTradePolicies } from '@/features/sites/api/trade-policies.api'
import type { TradePolicies } from '@/features/sites/api/trade-policies.schemas'

export const useTradePolicies = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.tradePolicies.all(siteId ?? ''),
    queryFn: () => fetchTradePolicies(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateTradePolicies = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (tradePolicies: TradePolicies) => updateTradePolicies(siteId, tradePolicies),
    onSuccess: (tradePolicies) => {
      queryClient.setQueryData(queryKeys.tradePolicies.all(siteId), tradePolicies)
    },
  })
}

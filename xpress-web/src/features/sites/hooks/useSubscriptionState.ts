import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchSubscriptionState } from '../api/subscription.api'

export const useSubscriptionState = (siteId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: queryKeys.subscription.state(siteId ?? ''),
    queryFn: () => fetchSubscriptionState(siteId!),
    enabled: Boolean(siteId) && enabled,
    staleTime: 30_000,
    refetchInterval: (query) => {
      if (!query.state.data) return false
      // Match Expo: poll every 2 minutes while subscription may be in flux
      return 2 * 60_000
    },
  })

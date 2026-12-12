import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { useSession } from '@/features/auth/hooks/useSession'
import { checkCanCreateSite } from '../api/sites.api'

export const useCanCreateSite = (enabled = true) => {
  const { session } = useSession()
  const userId = session?.userId ?? ''

  return useQuery({
    queryKey: queryKeys.sites.canCreate(userId),
    queryFn: checkCanCreateSite,
    enabled: enabled && Boolean(userId),
    staleTime: 30_000,
  })
}

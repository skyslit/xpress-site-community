import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { useSession } from '@/features/auth/hooks/useSession'
import { fetchSites } from '../api/sites.api'

/**
 * Site membership, and by extension the user's default site, lives here rather
 * than on the session: /whoami cannot supply it.
 */
export const useSites = () => {
  const { session } = useSession()
  const userId = session?.userId ?? ''

  return useQuery({
    queryKey: queryKeys.sites.all(userId),
    queryFn: fetchSites,
    enabled: Boolean(userId),
  })
}

import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchAppConfig } from '../api/config.api'

export const useAppConfig = () => {
  const query = useQuery({
    queryKey: queryKeys.appConfig,
    queryFn: fetchAppConfig,
    staleTime: 5 * 60_000,
  })

  return {
    ...query,
    enableSiteTrialMode: query.data?.data.enableSiteTrialMode ?? false,
  }
}

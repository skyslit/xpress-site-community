import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchBuilderNavbarFooter } from '@/features/sites/api/site-builder.api'

export const useBuilderNavbarFooter = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.builder.navbarFooter(siteId ?? ''),
    queryFn: () => fetchBuilderNavbarFooter(siteId!),
    enabled: Boolean(siteId),
  })

import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchBuilderDrafts } from '@/features/sites/api/site-builder.api'

export const useBuilderDrafts = (siteId: string) =>
  useQuery({
    queryKey: queryKeys.builder.drafts(siteId),
    queryFn: () => fetchBuilderDrafts(siteId),
  })

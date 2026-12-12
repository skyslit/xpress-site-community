import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchBranding, updateBranding } from '@/features/sites/api/branding.api'
import type { Branding } from '@/features/sites/api/branding.schemas'

export const useBranding = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.branding.all(siteId ?? ''),
    queryFn: () => fetchBranding(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateBranding = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (branding: Branding) => updateBranding(siteId, branding),
    onSuccess: (branding) => {
      queryClient.setQueryData(queryKeys.branding.all(siteId), branding)
    },
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchFaviconSeo, updateFaviconSeo } from '@/features/sites/api/favicon-seo.api'
import type { FaviconSeo } from '@/features/sites/api/favicon-seo.schemas'

export const useFaviconSeo = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.faviconSeo.all(siteId ?? ''),
    queryFn: () => fetchFaviconSeo(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateFaviconSeo = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (faviconSeo: FaviconSeo) => updateFaviconSeo(siteId, faviconSeo),
    onSuccess: (faviconSeo) => {
      queryClient.setQueryData(queryKeys.faviconSeo.all(siteId), faviconSeo)
    },
  })
}

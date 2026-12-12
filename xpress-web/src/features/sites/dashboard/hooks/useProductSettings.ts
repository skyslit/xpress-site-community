import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchProductSettings,
  updateProductSettings,
} from '@/features/sites/api/product-settings.api'
import type { ProductSettings } from '@/features/sites/api/product-settings.schemas'

export const useProductSettings = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.productSettings.all(siteId ?? ''),
    queryFn: () => fetchProductSettings(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateProductSettings = (siteId: string) => {
  const queryClient = useQueryClient()
  const queryKey = queryKeys.productSettings.all(siteId)

  return useMutation({
    mutationFn: (productSettings: ProductSettings) =>
      updateProductSettings(siteId, productSettings),
    onMutate: async (productSettings) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<ProductSettings>(queryKey)
      queryClient.setQueryData(queryKey, productSettings)
      return { previous }
    },
    onError: (_error, _productSettings, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous)
      }
    },
  })
}

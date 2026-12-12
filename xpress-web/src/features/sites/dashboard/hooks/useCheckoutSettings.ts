import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchCheckoutSettings,
  updateCheckoutSettings,
} from '@/features/sites/api/checkout-settings.api'
import type { CheckoutSettings } from '@/features/sites/api/checkout-settings.schemas'

export const useCheckoutSettings = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.checkoutSettings.all(siteId ?? ''),
    queryFn: () => fetchCheckoutSettings(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateCheckoutSettings = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (checkoutSettings: CheckoutSettings) =>
      updateCheckoutSettings(siteId, checkoutSettings),
    onSuccess: (checkoutSettings) => {
      queryClient.setQueryData(queryKeys.checkoutSettings.all(siteId), checkoutSettings)
    },
  })
}

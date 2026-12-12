import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchDeliverySettings,
  saveInternationalOption,
  saveStoreAddress,
  updateDeliveryOptions,
  type StoreAddressInput,
} from '@/features/sites/api/delivery-settings.api'
import type {
  DeliveryOption,
  DeliverySettings,
  InternationalOption,
} from '@/features/sites/api/delivery-settings.schemas'

const patchDeliverySettings = (
  queryClient: QueryClient,
  siteId: string,
  patch: Partial<DeliverySettings>,
) => {
  queryClient.setQueryData<DeliverySettings>(
    queryKeys.deliverySettings.all(siteId),
    (prev) => ({
      deliveryOptions: prev?.deliveryOptions ?? [],
      storeAddress: prev?.storeAddress ?? null,
      internationalOption: prev?.internationalOption ?? null,
      ...patch,
    }),
  )
}

export const useDeliverySettings = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.deliverySettings.all(siteId ?? ''),
    queryFn: () => fetchDeliverySettings(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateDeliveryOptions = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (deliveryOptions: DeliveryOption[]) =>
      updateDeliveryOptions(siteId, deliveryOptions),
    onSuccess: (deliveryOptions) => {
      patchDeliverySettings(queryClient, siteId, { deliveryOptions })
    },
  })
}

export const useSaveStoreAddress = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (address: StoreAddressInput) => saveStoreAddress(siteId, address),
    onSuccess: (storeAddress) => {
      patchDeliverySettings(queryClient, siteId, { storeAddress })
    },
  })
}

export const useSaveInternationalOption = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (internationalOption: InternationalOption) =>
      saveInternationalOption(siteId, internationalOption),
    onSuccess: (internationalOption) => {
      patchDeliverySettings(queryClient, siteId, { internationalOption })
    },
  })
}


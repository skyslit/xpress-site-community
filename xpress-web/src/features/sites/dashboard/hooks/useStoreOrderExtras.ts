import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  fetchSavedCustomers,
  saveSavedCustomer,
} from '@/features/sites/api/store-customers.api'
import { fetchSavedBoxes, saveSavedBox } from '@/features/sites/api/store-saved-boxes.api'
import { queryKeys } from '@/lib/query/keys'

export const useSavedCustomers = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.savedCustomers.all(siteId ?? ''),
    queryFn: () => fetchSavedCustomers(siteId!),
    enabled: Boolean(siteId),
  })

export const useSaveSavedCustomer = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Parameters<typeof saveSavedCustomer>[1]) =>
      saveSavedCustomer(siteId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.savedCustomers.all(siteId) })
    },
  })
}

export const useSavedBoxes = (siteId: string | undefined, enabled = true) =>
  useQuery({
    queryKey: queryKeys.savedBoxes.all(siteId ?? ''),
    queryFn: () => fetchSavedBoxes(siteId!),
    enabled: Boolean(siteId) && enabled,
  })

export const useSaveSavedBox = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: Parameters<typeof saveSavedBox>[1]) => saveSavedBox(siteId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.savedBoxes.all(siteId) })
    },
  })
}


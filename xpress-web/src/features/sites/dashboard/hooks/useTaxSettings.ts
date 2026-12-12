import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import type { BasicInfo } from '@/features/sites/api/basic-info.schemas'
import { fetchTaxSettings, updateTaxSettings } from '@/features/sites/api/tax-settings.api'
import type { TaxSettings } from '@/features/sites/api/tax-settings.schemas'

export const useTaxSettings = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.taxSettings.all(siteId ?? ''),
    queryFn: () => fetchTaxSettings(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateTaxSettings = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (taxSettings: TaxSettings) => updateTaxSettings(siteId, taxSettings),
    onSuccess: (taxSettings) => {
      queryClient.setQueryData(queryKeys.taxSettings.all(siteId), taxSettings)
      queryClient.setQueryData<BasicInfo>(queryKeys.basicInfo.all(siteId), (prev) => {
        if (!prev) return prev
        return {
          ...prev,
          gstin: taxSettings.gstEnabled ? taxSettings.gstNumber : '',
        }
      })
    },
  })
}

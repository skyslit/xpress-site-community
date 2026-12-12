import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchDisplaySettings,
  updateDisplaySettings,
} from '@/features/sites/api/display-settings.api'
import type { DisplaySettings } from '@/features/sites/api/display-settings.schemas'

export const useDisplaySettings = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.displaySettings.all(siteId ?? ''),
    queryFn: () => fetchDisplaySettings(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateDisplaySettings = (siteId: string) => {
  const queryClient = useQueryClient()
  const queryKey = queryKeys.displaySettings.all(siteId)

  return useMutation({
    mutationFn: (displaySettings: DisplaySettings) =>
      updateDisplaySettings(siteId, displaySettings),
    onMutate: async (displaySettings) => {
      await queryClient.cancelQueries({ queryKey })
      const previous = queryClient.getQueryData<DisplaySettings>(queryKey)
      queryClient.setQueryData(queryKey, displaySettings)
      return { previous }
    },
    onError: (_error, _displaySettings, context) => {
      if (context?.previous) {
        queryClient.setQueryData(queryKey, context.previous)
      }
    },
  })
}

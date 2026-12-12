import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchSocialSettings,
  fetchSocialSettingsDefaults,
  updateSocialSettings,
} from '@/features/sites/api/social-settings.api'
import type { SocialSettings } from '@/features/sites/api/social-settings.schemas'

export const useSocialSettings = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.socialSettings.all(siteId ?? ''),
    queryFn: () => fetchSocialSettings(siteId!),
    enabled: Boolean(siteId),
  })

export const useSocialSettingsDefaults = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.socialSettings.defaults(siteId ?? ''),
    queryFn: () => fetchSocialSettingsDefaults(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateSocialSettings = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (socialSettings: SocialSettings) =>
      updateSocialSettings(siteId, socialSettings),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.socialSettings.all(siteId),
      })
    },
  })
}

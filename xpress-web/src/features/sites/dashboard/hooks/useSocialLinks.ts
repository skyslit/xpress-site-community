import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchSocialLinks,
  updateSocialLinks,
} from '@/features/sites/api/social-links.api'
import type { SocialLinks } from '@/features/sites/api/social-links.schemas'
import type { WhatsAppWidget } from '@/features/sites/api/whatsapp-widget.schemas'

export const useSocialLinks = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.socialLinks.all(siteId ?? ''),
    queryFn: () => fetchSocialLinks(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateSocialLinks = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (socialLinks: SocialLinks) => updateSocialLinks(siteId, socialLinks),
    onSuccess: (socialLinks) => {
      queryClient.setQueryData(queryKeys.socialLinks.all(siteId), socialLinks)
      queryClient.setQueryData(queryKeys.whatsappNumber.all(siteId), socialLinks.whatsapp)
      queryClient.setQueryData<WhatsAppWidget>(
        queryKeys.whatsappWidget.all(siteId),
        (current) =>
          current
            ? {
                whatsapp: socialLinks.whatsapp,
                enabled: socialLinks.whatsapp ? current.enabled : false,
              }
            : current,
      )
    },
  })
}

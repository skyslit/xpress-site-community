import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchWhatsAppNumber, updateWhatsAppNumber } from '@/features/sites/api/whatsapp.api'
import type { SocialLinks } from '@/features/sites/api/social-links.schemas'
import type { WhatsAppWidget } from '@/features/sites/api/whatsapp-widget.schemas'

export const useWhatsAppNumber = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.whatsappNumber.all(siteId ?? ''),
    queryFn: () => fetchWhatsAppNumber(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateWhatsAppNumber = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (whatsapp: string) => updateWhatsAppNumber(siteId, whatsapp),
    onSuccess: (whatsapp) => {
      queryClient.setQueryData(queryKeys.whatsappNumber.all(siteId), whatsapp)
      queryClient.setQueryData<SocialLinks>(queryKeys.socialLinks.all(siteId), (current) =>
        current ? { ...current, whatsapp } : current,
      )
      queryClient.setQueryData<WhatsAppWidget>(
        queryKeys.whatsappWidget.all(siteId),
        (current) =>
          current
            ? {
                whatsapp,
                enabled: whatsapp ? current.enabled : false,
              }
            : current,
      )
    },
  })
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  fetchWhatsAppWidget,
  updateWhatsAppWidget,
} from '@/features/sites/api/whatsapp-widget.api'
import type {
  UpdateWhatsAppWidgetInput,
  WhatsAppWidget,
} from '@/features/sites/api/whatsapp-widget.schemas'
import type { SocialLinks } from '@/features/sites/api/social-links.schemas'

export const useWhatsAppWidget = (siteId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.whatsappWidget.all(siteId ?? ''),
    queryFn: () => fetchWhatsAppWidget(siteId!),
    enabled: Boolean(siteId),
  })

export const useUpdateWhatsAppWidget = (siteId: string) => {
  const queryClient = useQueryClient()
  const widgetKey = queryKeys.whatsappWidget.all(siteId)

  return useMutation({
    mutationFn: (input: UpdateWhatsAppWidgetInput) => updateWhatsAppWidget(siteId, input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: widgetKey })
      const previous = queryClient.getQueryData<WhatsAppWidget>(widgetKey)
      if (!previous) return

      queryClient.setQueryData<WhatsAppWidget>(widgetKey, {
        enabled: input.enabled,
        whatsapp: input.whatsapp !== undefined ? input.whatsapp : previous.whatsapp,
      })

      return { previous }
    },
    onError: (_error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(widgetKey, context.previous)
      }
    },
    onSuccess: (whatsappWidget) => {
      queryClient.setQueryData(widgetKey, whatsappWidget)
      queryClient.setQueryData(queryKeys.whatsappNumber.all(siteId), whatsappWidget.whatsapp)
      queryClient.setQueryData<SocialLinks>(queryKeys.socialLinks.all(siteId), (current) =>
        current ? { ...current, whatsapp: whatsappWidget.whatsapp } : current,
      )
    },
  })
}

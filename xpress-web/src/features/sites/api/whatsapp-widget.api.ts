import { client } from '@/lib/http/client'
import {
  whatsappWidgetResponseSchema,
  type UpdateWhatsAppWidgetInput,
  type WhatsAppWidget,
} from './whatsapp-widget.schemas'

export const fetchWhatsAppWidget = async (siteId: string): Promise<WhatsAppWidget> => {
  const { data } = await client.get('/sites/v1/whatsapp-widget', {
    params: { siteId },
  })
  return whatsappWidgetResponseSchema.parse(data).whatsappWidget
}

export const updateWhatsAppWidget = async (
  siteId: string,
  input: UpdateWhatsAppWidgetInput,
): Promise<WhatsAppWidget> => {
  const { data } = await client.put('/sites/v1/whatsapp-widget', input, {
    params: { siteId },
  })
  return whatsappWidgetResponseSchema.parse(data).whatsappWidget
}

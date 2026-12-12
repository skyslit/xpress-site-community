import { z } from 'zod'

export const whatsappWidgetSchema = z.object({
  enabled: z.boolean(),
  whatsapp: z.string(),
})

export const whatsappWidgetResponseSchema = z.object({
  whatsappWidget: whatsappWidgetSchema,
})

export type WhatsAppWidget = z.infer<typeof whatsappWidgetSchema>

export type UpdateWhatsAppWidgetInput = {
  enabled: boolean
  whatsapp?: string
}

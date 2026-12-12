import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

const whatsappDigitsSchema = z
  .string()
  .transform((value) => value.replace(/\D/g, ''))
  .refine((digits) => digits === '' || (digits.length > 5 && digits.length <= 15), {
    message: 'WhatsApp number must be between 6 and 15 digits',
  })

export const putWhatsAppWidgetBodySchema = z.object({
  enabled: z.boolean(),
  whatsapp: whatsappDigitsSchema.optional(),
})

export type WhatsAppWidget = {
  enabled: boolean
  whatsapp: string
}

export type PutWhatsAppWidgetBody = z.infer<typeof putWhatsAppWidgetBodySchema>

export class WhatsAppWidgetError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'WhatsAppWidgetError'
    this.status = status
  }
}

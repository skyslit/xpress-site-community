import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const putWhatsAppBodySchema = z.object({
  whatsapp: z
    .string()
    .transform((value) => value.replace(/\D/g, ''))
    .refine((digits) => digits === '' || (digits.length > 5 && digits.length <= 15), {
      message: 'WhatsApp number must be between 6 and 15 digits',
    }),
})

export type PutWhatsAppBody = z.infer<typeof putWhatsAppBodySchema>

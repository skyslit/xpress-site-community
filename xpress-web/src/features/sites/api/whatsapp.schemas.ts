import { z } from 'zod'

export const whatsappResponseSchema = z.object({
  whatsapp: z.string(),
})

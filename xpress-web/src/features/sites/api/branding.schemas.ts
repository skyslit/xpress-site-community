import { z } from 'zod'

export const brandingSchema = z.object({
  primaryColor: z.string(),
  primaryColorName: z.string(),
})

export const brandingResponseSchema = z.object({
  branding: brandingSchema,
})

export type Branding = z.infer<typeof brandingSchema>

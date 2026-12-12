import { z } from 'zod'

export const socialLinksSchema = z.object({
  facebook: z.string(),
  instagram: z.string(),
  twitter: z.string(),
  linkedin: z.string(),
  youtube: z.string(),
  whatsapp: z.string(),
})

export const socialLinksResponseSchema = z.object({
  socialLinks: socialLinksSchema,
})

export type SocialLinks = z.infer<typeof socialLinksSchema>

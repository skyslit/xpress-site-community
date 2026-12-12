import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export type SocialLinks = {
  facebook: string
  instagram: string
  twitter: string
  linkedin: string
  youtube: string
  whatsapp: string
}

export const socialLinksSchema = z
  .object({
    facebook: z.string().trim(),
    instagram: z.string().trim(),
    twitter: z.string().trim(),
    linkedin: z.string().trim(),
    youtube: z.string().trim(),
    whatsapp: z
      .string()
      .transform((value) => value.replace(/\D/g, ''))
      .refine((digits) => digits === '' || (digits.length > 5 && digits.length <= 15), {
        message: 'WhatsApp number must be between 6 and 15 digits',
      }),
  })
  .transform(
    (links): SocialLinks => ({
      facebook: links.facebook,
      instagram: links.instagram,
      twitter: links.twitter,
      linkedin: links.linkedin,
      youtube: links.youtube,
      whatsapp: links.whatsapp ?? '',
    }),
  )

export const putSocialLinksBodySchema = z.object({
  socialLinks: socialLinksSchema,
})

export class SocialLinksError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'SocialLinksError'
    this.status = status
  }
}

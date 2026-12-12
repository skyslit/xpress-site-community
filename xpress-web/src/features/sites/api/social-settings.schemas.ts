import { z } from 'zod'

export const socialSettingsSchema = z.object({
  autoReplyDms: z.array(z.string()),
  autoReplyComments: z.array(z.string()),
})

export const socialSettingsResponseSchema = z.object({
  socialSettings: socialSettingsSchema.nullable(),
})

export const socialSettingsDefaultsResponseSchema = z.object({
  defaults: socialSettingsSchema,
  randomChoices: z.boolean().optional().default(true),
})

export const putSocialSettingsResponseSchema = z.object({
  success: z.literal(true),
  message: z.string().optional(),
})

export type SocialSettings = z.infer<typeof socialSettingsSchema>

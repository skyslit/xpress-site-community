import { z } from 'zod'

export const displaySettingsSchema = z.object({
  showPaymentBadges: z.boolean(),
})

export const displaySettingsResponseSchema = z.object({
  displaySettings: displaySettingsSchema,
})

export type DisplaySettings = z.infer<typeof displaySettingsSchema>

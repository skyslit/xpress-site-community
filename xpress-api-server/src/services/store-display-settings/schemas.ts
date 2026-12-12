import { z } from 'zod'

export const displaySettingsSchema = z.object({
  showPaymentBadges: z.boolean(),
})

export const putDisplaySettingsBodySchema = z.object({
  displaySettings: displaySettingsSchema,
})

export type DisplaySettings = z.infer<typeof displaySettingsSchema>

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  showPaymentBadges: true,
}

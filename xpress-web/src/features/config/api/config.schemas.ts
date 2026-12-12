import { z } from 'zod'

export const appConfigResponseSchema = z.object({
  success: z.boolean(),
  data: z.looseObject({
    enableSiteTrialMode: z.boolean().optional(),
  }),
})

export type AppConfigResponse = z.infer<typeof appConfigResponseSchema>

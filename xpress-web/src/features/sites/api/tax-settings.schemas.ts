import { z } from 'zod'

export const taxSettingsSchema = z.object({
  gstEnabled: z.boolean(),
  gstNumber: z.string(),
  selectedState: z.string(),
  defaultGstRate: z.number().min(0).max(100),
  defaultHsnSac: z.string(),
  taxInclusive: z.boolean(),
})

export const taxSettingsResponseSchema = z.object({
  taxSettings: taxSettingsSchema,
})

export type TaxSettings = z.infer<typeof taxSettingsSchema>

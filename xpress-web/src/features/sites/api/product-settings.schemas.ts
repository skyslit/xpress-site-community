import { z } from 'zod'

export const productSettingsSchema = z.object({
  showStockOnStore: z.boolean(),
})

export const productSettingsResponseSchema = z.object({
  productSettings: productSettingsSchema,
})

export type ProductSettings = z.infer<typeof productSettingsSchema>

import { z } from 'zod'

export const productSettingsSchema = z.object({
  showStockOnStore: z.boolean(),
})

export const putProductSettingsBodySchema = z.object({
  productSettings: productSettingsSchema,
})

export type ProductSettings = z.infer<typeof productSettingsSchema>

export const DEFAULT_PRODUCT_SETTINGS: ProductSettings = {
  showStockOnStore: true,
}

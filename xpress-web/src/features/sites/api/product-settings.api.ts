import { client } from '@/lib/http/client'
import {
  productSettingsResponseSchema,
  productSettingsSchema,
  type ProductSettings,
} from './product-settings.schemas'

export const fetchProductSettings = async (siteId: string): Promise<ProductSettings> => {
  const { data } = await client.get('/sites/v1/store/product-settings', {
    params: { siteId },
  })
  return productSettingsResponseSchema.parse(data).productSettings
}

export const updateProductSettings = async (
  siteId: string,
  productSettings: ProductSettings,
): Promise<ProductSettings> => {
  const body = productSettingsSchema.parse(productSettings)
  const { data } = await client.put(
    '/sites/v1/store/product-settings',
    { productSettings: body },
    { params: { siteId } },
  )
  return productSettingsResponseSchema.parse(data).productSettings
}

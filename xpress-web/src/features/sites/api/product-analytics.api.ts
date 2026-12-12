import { z } from 'zod'
import { client } from '@/lib/http/client'

export const productWhoViewedMetricSchema = z.enum([
  'product-views',
  'product-add-to-cart',
  'product-purchase',
])

export type ProductWhoViewedMetric = z.infer<typeof productWhoViewedMetricSchema>

export const productWhoViewedResponseSchema = z.object({
  totalCount: z.number(),
  users: z.array(
    z.object({
      instagramUserName: z.string().nullable().optional(),
    }),
  ),
})

export const fetchProductWhoViewed = async (
  siteId: string,
  productId: string,
  metric: ProductWhoViewedMetric,
) => {
  const { data } = await client.get(
    `/sites/v1/store/manage/products/${productId}/who-viewed`,
    { params: { siteId, metric } },
  )
  return productWhoViewedResponseSchema.parse(data)
}

import { client } from '@/lib/http/client'
import {
  inAppSaleProductsListSchema,
  type InAppSaleProduct,
} from '@/features/sites/lib/in-app-sale/in-app-sale-product'

const PAGE_LIMIT = 100

export const fetchInAppSaleProducts = async (siteId: string): Promise<InAppSaleProduct[]> => {
  const allProducts: InAppSaleProduct[] = []
  let page = 1
  let hasNextPage = true

  while (hasNextPage) {
    const { data } = await client.get('/sites/v1/store/manage/products', {
      params: { siteId, page, limit: PAGE_LIMIT },
    })
    const parsed = inAppSaleProductsListSchema.parse(data)
    allProducts.push(...parsed.products)
    hasNextPage = parsed.pagination.hasNextPage
    page++
  }

  return allProducts
}

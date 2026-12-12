import { client } from '@/lib/http/client'
import {
  abandonedCartDetailResponseSchema,
  abandonedCartsListResponseSchema,
  type AbandonedCart,
  type AbandonedCartsListResponse,
  type ListAbandonedCartsParams,
} from './abandoned-carts.schemas'

export const ABANDONED_CARTS_PAGE_SIZE = 20

export const fetchAbandonedCarts = async (
  siteId: string,
  params: ListAbandonedCartsParams = {},
): Promise<AbandonedCartsListResponse> => {
  const { data } = await client.get('/sites/v1/store/abandoned-carts', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? ABANDONED_CARTS_PAGE_SIZE,
      search: params.search || undefined,
    },
  })
  return abandonedCartsListResponseSchema.parse(data)
}

export const fetchAbandonedCart = async (
  siteId: string,
  cartId: string,
): Promise<AbandonedCart> => {
  const { data } = await client.get(`/sites/v1/store/abandoned-carts/${cartId}`, {
    params: { siteId },
  })
  return abandonedCartDetailResponseSchema.parse(data).cart
}

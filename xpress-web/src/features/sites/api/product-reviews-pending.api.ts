import { client } from '@/lib/http/client'
import {
  pendingProductReviewsResponseSchema,
  type ListPendingProductReviewsParams,
  type PendingProductReviewsResponse,
} from './product-reviews-pending.schemas'

export const PENDING_REVIEWS_PAGE_SIZE = 20

export const fetchPendingProductReviews = async (
  siteId: string,
  params: ListPendingProductReviewsParams = {},
): Promise<PendingProductReviewsResponse> => {
  const { data } = await client.get('/sites/v1/store/reviews/pending', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? PENDING_REVIEWS_PAGE_SIZE,
    },
  })
  return pendingProductReviewsResponseSchema.parse(data)
}

import type {
  CreateCollectionPayload,
  StoreCollection,
} from './collections'
import { STORE_GROUP_SUBTITLE_MAX } from './collections'

export type StoreCategory = StoreCollection

export const CATEGORY_SUBTITLE_MAX = STORE_GROUP_SUBTITLE_MAX
export const CATEGORY_PRODUCTS_LIST_LIMIT = 1000

export type CategoryProductsLocationState = {
  openAddProducts?: boolean
}

export type CreateCategoryPayload = CreateCollectionPayload

export type UpdateCategoryPayload = Partial<CreateCategoryPayload>

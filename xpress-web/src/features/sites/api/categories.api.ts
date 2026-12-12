import { client } from '@/lib/http/client'
import {
  CATEGORY_PRODUCTS_LIST_LIMIT,
  type CreateCategoryPayload,
  type UpdateCategoryPayload,
} from '@/features/sites/lib/categories'
import {
  categoryMutationResponseSchema,
  categoryProductsResponseSchema,
  categoryResponseSchema,
  categoriesListResponseSchema,
  syncCategoryProductsResponseSchema,
} from './categories.schemas'

export type ListCategoriesParams = {
  page?: number
  limit?: number
  search?: string
}

export const fetchCategories = async (siteId: string, params: ListCategoriesParams = {}) => {
  const { data } = await client.get('/sites/v1/store/categories', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? 50,
      search: params.search?.trim() || undefined,
    },
  })
  return categoriesListResponseSchema.parse(data)
}

export const fetchCategory = async (siteId: string, categoryId: string) => {
  const { data } = await client.get(`/sites/v1/store/categories/${categoryId}`, {
    params: { siteId },
  })
  return categoryResponseSchema.parse(data).category
}

export const createCategory = async (siteId: string, payload: CreateCategoryPayload) => {
  const { data } = await client.post('/sites/v1/store/categories', payload, {
    params: { siteId },
  })
  return categoryMutationResponseSchema.parse(data).category
}

export const updateCategory = async (
  siteId: string,
  categoryId: string,
  payload: UpdateCategoryPayload,
) => {
  const { data } = await client.patch(`/sites/v1/store/categories/${categoryId}`, payload, {
    params: { siteId },
  })
  return categoryMutationResponseSchema.parse(data).category
}

export const deleteCategory = async (siteId: string, categoryId: string) => {
  await client.delete(`/sites/v1/store/categories/${categoryId}`, {
    params: { siteId },
  })
}

export const fetchCategoryProducts = async (
  siteId: string,
  categoryId: string,
  params: { page?: number; limit?: number; search?: string } = {},
) => {
  const { data } = await client.get(`/sites/v1/store/categories/${categoryId}/products`, {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? CATEGORY_PRODUCTS_LIST_LIMIT,
      search: params.search?.trim() || undefined,
    },
  })
  return categoryProductsResponseSchema.parse(data)
}

export const removeCategoryProduct = async (
  siteId: string,
  categoryId: string,
  productId: string,
) => {
  await client.delete(`/sites/v1/store/categories/${categoryId}/products/${productId}`, {
    params: { siteId },
  })
}

export const syncCategoryProducts = async (
  siteId: string,
  categoryId: string,
  payload: { productIdsToAdd: string[]; productIdsToRemove: string[] },
) => {
  const { data } = await client.put(
    '/sites/v1/store/category-products/sync',
    {
      siteId,
      categoryId,
      productIdsToAdd: payload.productIdsToAdd,
      productIdsToRemove: payload.productIdsToRemove,
    },
    { params: { siteId } },
  )
  return syncCategoryProductsResponseSchema.parse(data)
}

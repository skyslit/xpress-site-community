import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  createCategory,
  deleteCategory,
  fetchCategory,
  fetchCategoryProducts,
  fetchCategories,
  removeCategoryProduct,
  syncCategoryProducts,
  updateCategory,
  type ListCategoriesParams,
} from '@/features/sites/api/categories.api'
import {
  CATEGORY_PRODUCTS_LIST_LIMIT,
  type CreateCategoryPayload,
  type UpdateCategoryPayload,
} from '@/features/sites/lib/categories'

export const useCategories = (
  siteId: string | undefined,
  params: ListCategoriesParams = {},
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.categories.list(
      siteId ?? '',
      params.search ?? '',
      params.page ?? 1,
      params.limit ?? 50,
    ),
    queryFn: () => fetchCategories(siteId!, params),
    enabled: Boolean(siteId) && enabled,
    placeholderData: keepPreviousData,
  })

/** Resolve selected categories by id (not limited to first list page). */
export const useCategoriesByIds = (
  siteId: string | undefined,
  categoryIds: string[],
  enabled = true,
) => {
  const idsKey = categoryIds.slice().sort().join(',')
  return useQuery({
    queryKey: queryKeys.categories.byIds(siteId ?? '', idsKey),
    queryFn: async () => {
      const results = await Promise.all(
        categoryIds.map(async (id) => {
          try {
            return await fetchCategory(siteId!, id)
          } catch {
            return null
          }
        }),
      )
      return results.filter(Boolean) as NonNullable<(typeof results)[number]>[]
    },
    enabled: Boolean(siteId) && enabled && categoryIds.length > 0,
  })
}

export const useCategory = (siteId: string | undefined, categoryId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.categories.detail(siteId ?? '', categoryId ?? ''),
    queryFn: () => fetchCategory(siteId!, categoryId!),
    enabled: Boolean(siteId && categoryId),
  })

export const useCategoryProducts = (
  siteId: string | undefined,
  categoryId: string | undefined,
  params: { page?: number; limit?: number; search?: string } = {},
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.categories.productsList(
      siteId ?? '',
      categoryId ?? '',
      params.search ?? '',
      params.page ?? 1,
      params.limit ?? CATEGORY_PRODUCTS_LIST_LIMIT,
    ),
    queryFn: () => fetchCategoryProducts(siteId!, categoryId!, params),
    enabled: Boolean(siteId && categoryId) && enabled,
    placeholderData: keepPreviousData,
  })

export const useCreateCategory = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateCategoryPayload) => createCategory(siteId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useUpdateCategory = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      categoryId,
      payload,
    }: {
      categoryId: string
      payload: UpdateCategoryPayload
    }) => updateCategory(siteId, categoryId, payload),
    onSuccess: (category) => {
      queryClient.setQueryData(queryKeys.categories.detail(siteId, category._id), category)
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useDeleteCategory = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (categoryId: string) => deleteCategory(siteId, categoryId),
    onSuccess: (_data, categoryId) => {
      queryClient.removeQueries({ queryKey: queryKeys.categories.detail(siteId, categoryId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useRemoveCategoryProduct = (siteId: string, categoryId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (productId: string) => removeCategoryProduct(siteId, categoryId, productId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.categories.productsAll(siteId, categoryId),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useSyncCategoryProducts = (siteId: string, categoryId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: { productIdsToAdd: string[]; productIdsToRemove: string[] }) =>
      syncCategoryProducts(siteId, categoryId, payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.categories.productsAll(siteId, categoryId),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.detail(siteId, categoryId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.categories.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

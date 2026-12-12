import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  addCollectionProduct,
  createCollection,
  deleteCollection,
  fetchCatalogProducts,
  fetchCollection,
  fetchCollectionProducts,
  fetchCollections,
  fetchProductsByIds,
  removeCollectionProduct,
  updateCollection,
  type ListCollectionsParams,
} from '@/features/sites/api/collections.api'
import type {
  CreateCollectionPayload,
  UpdateCollectionPayload,
} from '@/features/sites/lib/collections'

export const useCollections = (
  siteId: string | undefined,
  params: ListCollectionsParams = {},
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.collections.list(
      siteId ?? '',
      params.search ?? '',
      params.page ?? 1,
      params.limit ?? 50,
    ),
    queryFn: () => fetchCollections(siteId!, params),
    enabled: Boolean(siteId) && enabled,
    placeholderData: keepPreviousData,
  })

export const useCollection = (siteId: string | undefined, collectionId: string | undefined) =>
  useQuery({
    queryKey: queryKeys.collections.detail(siteId ?? '', collectionId ?? ''),
    queryFn: () => fetchCollection(siteId!, collectionId!),
    enabled: Boolean(siteId && collectionId),
  })

export const useCollectionProducts = (
  siteId: string | undefined,
  collectionId: string | undefined,
  params: { page?: number; limit?: number; search?: string } = {},
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.collections.productsList(
      siteId ?? '',
      collectionId ?? '',
      params.search ?? '',
      params.page ?? 1,
      params.limit ?? 100,
    ),
    queryFn: () => fetchCollectionProducts(siteId!, collectionId!, params),
    enabled: Boolean(siteId && collectionId) && enabled,
    placeholderData: keepPreviousData,
  })

export const useCatalogProducts = (
  siteId: string | undefined,
  params: { page?: number; limit?: number; search?: string } = {},
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.products.catalogList(
      siteId ?? '',
      params.search ?? '',
      params.page ?? 1,
      params.limit ?? 50,
    ),
    queryFn: () => fetchCatalogProducts(siteId!, params),
    enabled: Boolean(siteId) && enabled,
  })

/** Resolve selected catalog products by id (not limited to first list page). */
export const useCatalogProductsByIds = (
  siteId: string | undefined,
  productIds: string[],
  enabled = true,
) => {
  const idsKey = productIds.slice().sort().join(',')
  return useQuery({
    queryKey: queryKeys.products.byIds(siteId ?? '', idsKey),
    queryFn: () => fetchProductsByIds(siteId!, productIds),
    enabled: Boolean(siteId) && enabled && productIds.length > 0,
  })
}

export const useCreateCollection = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateCollectionPayload) => createCollection(siteId, payload),
    onSuccess: (collection) => {
      queryClient.setQueryData(queryKeys.collections.detail(siteId, collection._id), collection)
      void queryClient.invalidateQueries({ queryKey: queryKeys.collections.all(siteId) })
    },
  })
}

export const useUpdateCollection = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      collectionId,
      payload,
    }: {
      collectionId: string
      payload: UpdateCollectionPayload
    }) => updateCollection(siteId, collectionId, payload),
    onSuccess: (collection) => {
      queryClient.setQueryData(queryKeys.collections.detail(siteId, collection._id), collection)
      void queryClient.invalidateQueries({ queryKey: queryKeys.collections.all(siteId) })
    },
  })
}

export const useDeleteCollection = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (collectionId: string) => deleteCollection(siteId, collectionId),
    onSuccess: (_data, collectionId) => {
      queryClient.removeQueries({ queryKey: queryKeys.collections.detail(siteId, collectionId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.collections.all(siteId) })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.collections.productsAll(siteId, collectionId),
      })
    },
  })
}

export const useAddCollectionProduct = (siteId: string, collectionId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (productId: string) => addCollectionProduct(siteId, collectionId, productId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.collections.productsAll(siteId, collectionId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.collections.detail(siteId, collectionId),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.collections.all(siteId) })
    },
  })
}

export const useRemoveCollectionProduct = (siteId: string, collectionId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (productId: string) =>
      removeCollectionProduct(siteId, collectionId, productId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.collections.productsAll(siteId, collectionId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.collections.detail(siteId, collectionId),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.collections.all(siteId) })
    },
  })
}

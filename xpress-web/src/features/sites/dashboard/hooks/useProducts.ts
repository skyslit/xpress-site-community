import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  createProduct,
  deleteProduct,
  createLinkedVariant,
  deleteLinkedOptionsDocument,
  deleteLinkedVariant,
  duplicateProduct,
  fetchProduct,
  fetchProductDigitalAssets,
  fetchProductLinkedOptions,
  fetchProducts,
  fetchUnpublishedProducts,
  publishProduct,
  saveProductDigitalAssets,
  unpublishProduct,
  updateLinkedMapping,
  updateLinkedOption,
  updateProduct,
  updateProductSlug,
  updateProductStock,
} from '@/features/sites/api/products.api'
import type {
  CreateProductPayload,
  UpdateLinkedOptionPayload,
  UpdateProductPayload,
  UpdateProductStockPayload,
} from '@/features/sites/api/products.schemas'
import type { StockFilter } from '@/features/sites/lib/products'
import { syncStoreSetupFlag } from '../lib/store-setup'

export type UseProductsOptions = {
  search: string
  stockFilter: StockFilter
  page: number
}

export const useProducts = (siteId: string | undefined, options: UseProductsOptions) => {
  const { search, stockFilter, page } = options

  return useQuery({
    queryKey: queryKeys.products.list(siteId ?? '', search, stockFilter, page),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
    queryFn: () =>
      fetchProducts(siteId!, {
        page,
        search: search || undefined,
        stockFilter,
      }),
  })
}

export const useProduct = (
  siteId: string | undefined,
  productId: string | undefined,
  options?: { unpublished?: boolean },
) =>
  useQuery({
    queryKey: queryKeys.products.detail(siteId ?? '', productId ?? '', options?.unpublished === true),
    queryFn: () =>
      fetchProduct(siteId!, productId!, { unpublished: options?.unpublished }),
    enabled: Boolean(siteId && productId),
  })

export const useUnpublishedProducts = (
  siteId: string | undefined,
  options: { search: string; page: number },
) => {
  const { search, page } = options

  return useQuery({
    queryKey: queryKeys.products.unpublishedList(siteId ?? '', search, page),
    enabled: Boolean(siteId),
    placeholderData: keepPreviousData,
    queryFn: () =>
      fetchUnpublishedProducts(siteId!, {
        page,
        search: search || undefined,
      }),
  })
}

export const useProductLinkedOptions = (
  siteId: string | undefined,
  productId: string | undefined,
  enabled = true,
  linkedOptionsCollectionId?: string,
) =>
  useQuery({
    queryKey: queryKeys.products.linkedOptions(
      siteId ?? '',
      productId ?? '',
      linkedOptionsCollectionId ?? '',
    ),
    queryFn: () =>
      fetchProductLinkedOptions(siteId!, productId!, linkedOptionsCollectionId),
    enabled: Boolean(siteId && productId) && enabled,
  })

export const useProductDigitalAssets = (
  siteId: string | undefined,
  productId: string | undefined,
  enabled = true,
) =>
  useQuery({
    queryKey: queryKeys.products.digitalAssets(siteId ?? '', productId ?? ''),
    queryFn: () => fetchProductDigitalAssets(siteId!, productId!),
    enabled: Boolean(siteId && productId) && enabled,
  })

export const useCreateProduct = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateProductPayload) => createProduct(siteId, payload),
    onSuccess: (product) => {
      queryClient.setQueryData(queryKeys.products.detail(siteId, product._id), product)
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
      syncStoreSetupFlag(queryClient, siteId, 'products')
    },
  })
}

export const useUpdateProductStock = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: UpdateProductStockPayload) => updateProductStock(siteId, payload),
    onSuccess: (product) => {
      queryClient.setQueryData(queryKeys.products.detail(siteId, product._id), product)
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useUpdateProduct = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: UpdateProductPayload) => updateProduct(siteId, payload),
    onSuccess: (product) => {
      queryClient.setQueryData(queryKeys.products.detail(siteId, product._id), product)
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useSaveProductDigitalAssets = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({
      productId,
      links,
    }: {
      productId: string
      links: Array<{ label: string; url: string }>
    }) => saveProductDigitalAssets(siteId, productId, links),
    onSuccess: (_result, { productId }) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.products.digitalAssets(siteId, productId),
      })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(siteId, productId) })
    },
  })
}

export const useDuplicateProduct = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ productId, name }: { productId: string; name: string }) =>
      duplicateProduct(siteId, productId, name),
    onSuccess: (product) => {
      queryClient.setQueryData(queryKeys.products.detail(siteId, product._id), product)
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useUpdateProductSlug = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ productId, slug }: { productId: string; slug: string }) =>
      updateProductSlug(siteId, productId, slug),
    onSuccess: (_result, { productId }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.detail(siteId, productId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useUnpublishProduct = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (productId: string) => unpublishProduct(siteId, productId),
    onSuccess: (result, productId) => {
      if (!result.success) return
      queryClient.removeQueries({ queryKey: queryKeys.products.detail(siteId, productId, false) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.unpublishedAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const usePublishProduct = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (productId: string) => publishProduct(siteId, productId),
    onSuccess: (result, productId) => {
      queryClient.removeQueries({ queryKey: queryKeys.products.detail(siteId, productId, true) })
      queryClient.setQueryData(
        queryKeys.products.detail(siteId, result.product._id, false),
        result.product,
      )
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.unpublishedAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useDeleteProduct = (siteId: string) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (productId: string) => deleteProduct(siteId, productId),
    onSuccess: (result, productId) => {
      if (!result.success) return
      queryClient.removeQueries({ queryKey: queryKeys.products.detail(siteId, productId, false) })
      queryClient.removeQueries({ queryKey: queryKeys.products.detail(siteId, productId, true) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.unpublishedAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

const setLinkedOptionsCache = (
  queryClient: ReturnType<typeof useQueryClient>,
  siteId: string,
  productId: string,
  document: Awaited<ReturnType<typeof createLinkedVariant>>['document'],
  linkedOptionsCollectionId?: string,
) => {
  const cacheValue = {
    document,
    productVariantId: document?._id ?? null,
  }
  queryClient.setQueryData(queryKeys.products.linkedOptions(siteId, productId), cacheValue)
  const collectionKey = document?._id ?? linkedOptionsCollectionId
  if (collectionKey) {
    queryClient.setQueryData(
      queryKeys.products.linkedOptions(siteId, productId, collectionKey),
      cacheValue,
    )
  }
}

export const useCreateLinkedVariant = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: { variantName: string; linkedOptionsCollectionId?: string }) =>
      createLinkedVariant(siteId, productId, payload),
    onSuccess: (result) => {
      setLinkedOptionsCache(queryClient, siteId, productId, result.document)
    },
  })
}

export const useUpdateLinkedOption = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: UpdateLinkedOptionPayload) =>
      updateLinkedOption(siteId, productId, payload),
    onSuccess: (result) => {
      setLinkedOptionsCache(queryClient, siteId, productId, result.document)
    },
  })
}

export const useUpdateLinkedMapping = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      linkedOptionsCollectionId: string
      match: Record<string, string>
      productId: string | null
    }) => updateLinkedMapping(siteId, productId, payload),
    onSuccess: (result) => {
      setLinkedOptionsCache(queryClient, siteId, productId, result.document)
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.all(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.products.catalogAll(siteId) })
      void queryClient.invalidateQueries({ queryKey: queryKeys.inAppSaleProducts.all(siteId) })
    },
  })
}

export const useDeleteLinkedVariant = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: {
      linkedOptionsCollectionId: string
      optionId: string
    }) => deleteLinkedVariant(siteId, productId, payload),
    onSuccess: (result) => {
      setLinkedOptionsCache(queryClient, siteId, productId, result.document)
    },
  })
}

export const useDeleteLinkedOptionsDocument = (siteId: string, productId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (linkedOptionsCollectionId: string) =>
      deleteLinkedOptionsDocument(siteId, productId, linkedOptionsCollectionId),
    onSuccess: (_result, linkedOptionsCollectionId) => {
      setLinkedOptionsCache(queryClient, siteId, productId, null, linkedOptionsCollectionId)
    },
  })
}

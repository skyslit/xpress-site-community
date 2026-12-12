import { client } from '@/lib/http/client'
import type { CreateProductPayload } from '@/features/sites/api/products.schemas'
import type { StockFilter } from '@/features/sites/lib/products'
import { PRODUCTS_PAGE_SIZE } from '@/features/sites/lib/products'
import {
  deleteProductResponseSchema,
  digitalAssetsResponseSchema,
  linkedOptionsMutationResponseSchema,
  linkedOptionsResponseSchema,
  productMutationResponseSchema,
  productResponseSchema,
  productsListResponseSchema,
  publishProductResponseSchema,
  saveDigitalAssetResponseSchema,
  unpublishProductResponseSchema,
  unpublishedProductsListResponseSchema,
  updateProductSlugResponseSchema,
  usedOptionTitlesResponseSchema,
  type PatchProductPayload,
  type UpdateLinkedOptionPayload,
  type UpdateProductPayload,
  type UpdateProductStockPayload,
} from './products.schemas'

export type ListProductsParams = {
  page: number
  search?: string
  stockFilter: StockFilter
}

export const fetchProducts = async (siteId: string, params: ListProductsParams) => {
  const { data } = await client.get('/sites/v1/store/manage/products', {
    params: {
      siteId,
      page: params.page,
      limit: PRODUCTS_PAGE_SIZE,
      search: params.search || undefined,
      stockFilter: params.stockFilter !== 'all' ? params.stockFilter : undefined,
    },
  })
  return productsListResponseSchema.parse(data)
}

export const createProduct = async (siteId: string, payload: CreateProductPayload) => {
  const { data } = await client.post('/sites/v1/store/manage/products', payload, {
    params: { siteId },
  })
  return productMutationResponseSchema.parse(data).product
}

export type ListUnpublishedProductsParams = {
  page: number
  search?: string
}

export const fetchUnpublishedProducts = async (
  siteId: string,
  params: ListUnpublishedProductsParams,
) => {
  const { data } = await client.get('/sites/v1/store/manage/products/unpublished', {
    params: {
      siteId,
      page: params.page,
      limit: PRODUCTS_PAGE_SIZE,
      search: params.search || undefined,
    },
  })
  return unpublishedProductsListResponseSchema.parse(data)
}

export const fetchUsedOptionTitles = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/store/manage/products/used-option-titles', {
    params: { siteId },
  })
  return usedOptionTitlesResponseSchema.parse(data).titles
}

export const publishProduct = async (siteId: string, productId: string) => {
  const { data } = await client.post(
    '/sites/v1/store/manage/products/unpublished/publish',
    { productId },
    { params: { siteId } },
  )
  return publishProductResponseSchema.parse(data)
}

export const fetchProduct = async (
  siteId: string,
  productId: string,
  options?: { unpublished?: boolean },
) => {
  const { data } = await client.get(`/sites/v1/store/manage/products/${productId}`, {
    params: {
      siteId,
      unpublished: options?.unpublished ? 'true' : undefined,
    },
  })
  return productResponseSchema.parse(data).product
}

export const updateProductStock = async (
  siteId: string,
  payload: UpdateProductStockPayload,
) => {
  const { data } = await client.put('/sites/v1/store/manage/products', payload, {
    params: { siteId },
  })
  return productMutationResponseSchema.parse(data).product
}

export const updateProduct = async (siteId: string, payload: UpdateProductPayload) => {
  const { data } = await client.put('/sites/v1/store/manage/products', payload, {
    params: { siteId },
  })
  return productMutationResponseSchema.parse(data).product
}

export const patchProduct = async (siteId: string, payload: PatchProductPayload) => {
  const { data } = await client.put('/sites/v1/store/manage/products', payload, {
    params: { siteId },
  })
  return productMutationResponseSchema.parse(data).product
}

export const updateProductOfferMeta = async (
  siteId: string,
  productId: string,
  offerMeta: Record<string, { isFeatured: boolean; sortIndex: number }>,
) => {
  const { data } = await client.put(
    '/sites/v1/store/manage/products',
    { productId, offerMeta },
    { params: { siteId } },
  )
  return productMutationResponseSchema.parse(data).product
}

export const saveProductDigitalAssets = async (
  siteId: string,
  productId: string,
  links: Array<{ label: string; url: string }>,
) => {
  const { data } = await client.put(
    `/sites/v1/store/manage/products/${productId}/digital-asset`,
    { links },
    { params: { siteId } },
  )
  return saveDigitalAssetResponseSchema.parse(data)
}

export const duplicateProduct = async (
  siteId: string,
  productId: string,
  name: string,
) => {
  const { data } = await client.post(
    '/sites/v1/store/manage/products/duplicate',
    { productId, name },
    { params: { siteId } },
  )
  return productMutationResponseSchema.parse(data).product
}

export const updateProductSlug = async (
  siteId: string,
  productId: string,
  slug: string,
) => {
  const { data } = await client.put(
    '/sites/v1/store/manage/products/update-slug',
    { productId, slug },
    { params: { siteId } },
  )
  return updateProductSlugResponseSchema.parse(data)
}

export const unpublishProduct = async (siteId: string, productId: string) => {
  const { data } = await client.delete('/sites/v1/store/manage/products', {
    params: { siteId, productId, softDelete: 'true' },
  })
  return unpublishProductResponseSchema.parse(data)
}

export const deleteProduct = async (siteId: string, productId: string) => {
  const { data } = await client.delete('/sites/v1/store/manage/products', {
    params: { siteId, productId },
  })
  return deleteProductResponseSchema.parse(data)
}

export const fetchProductLinkedOptions = async (
  siteId: string,
  productId: string,
  linkedOptionsCollectionId?: string,
) => {
  const { data } = await client.get(
    `/sites/v1/store/manage/products/${productId}/linked-options`,
    {
      params: {
        siteId,
        linkedOptionsCollectionId: linkedOptionsCollectionId || undefined,
      },
    },
  )
  return linkedOptionsResponseSchema.parse(data)
}

export const deleteLinkedOptionsDocument = async (
  siteId: string,
  productId: string,
  linkedOptionsCollectionId: string,
) => {
  const { data } = await client.delete(
    `/sites/v1/store/manage/products/${productId}/linked-options`,
    {
      params: { siteId },
      data: { linkedOptionsCollectionId },
    },
  )
  return linkedOptionsMutationResponseSchema.pick({ success: true }).parse(data)
}

export const createLinkedVariant = async (
  siteId: string,
  productId: string,
  payload: { variantName: string; linkedOptionsCollectionId?: string },
) => {
  const { data } = await client.post(
    `/sites/v1/store/manage/products/${productId}/linked-options/create-variant`,
    payload,
    { params: { siteId } },
  )
  return linkedOptionsMutationResponseSchema.parse(data)
}

export const updateLinkedMapping = async (
  siteId: string,
  productId: string,
  payload: {
    linkedOptionsCollectionId: string
    match: Record<string, string>
    productId: string | null
  },
) => {
  const { data } = await client.patch(
    `/sites/v1/store/manage/products/${productId}/linked-options/update-mapping`,
    payload,
    { params: { siteId } },
  )
  return linkedOptionsMutationResponseSchema.parse(data)
}

export const updateLinkedOption = async (
  siteId: string,
  productId: string,
  payload: UpdateLinkedOptionPayload,
) => {
  const { data } = await client.put(
    `/sites/v1/store/manage/products/${productId}/linked-options/update-option`,
    payload,
    { params: { siteId } },
  )
  return linkedOptionsMutationResponseSchema.parse(data)
}

export const deleteLinkedVariant = async (
  siteId: string,
  productId: string,
  payload: {
    linkedOptionsCollectionId: string
    optionId: string
  },
) => {
  const { data } = await client.delete(
    `/sites/v1/store/manage/products/${productId}/linked-options/delete-variant`,
    {
      params: { siteId },
      data: payload,
    },
  )
  return linkedOptionsMutationResponseSchema.parse(data)
}

export const fetchProductDigitalAssets = async (siteId: string, productId: string) => {
  const { data } = await client.get(
    `/sites/v1/store/manage/products/${productId}/digital-asset`,
    { params: { siteId } },
  )
  return digitalAssetsResponseSchema.parse(data)
}

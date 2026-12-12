import { client } from '@/lib/http/client'
import { z } from 'zod'
import type {
  CreateCollectionPayload,
  UpdateCollectionPayload,
} from '@/features/sites/lib/collections'
import {
  addCollectionProductResponseSchema,
  catalogProductsResponseSchema,
  collectionMutationResponseSchema,
  collectionProductSchema,
  collectionProductsResponseSchema,
  collectionResponseSchema,
  collectionsListResponseSchema,
} from './collections.schemas'

export type ListCollectionsParams = {
  page?: number
  limit?: number
  search?: string
}

export const fetchCollections = async (siteId: string, params: ListCollectionsParams = {}) => {
  const { data } = await client.get('/sites/v1/store/collections', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? 50,
      search: params.search?.trim() || undefined,
    },
  })
  return collectionsListResponseSchema.parse(data)
}

export const fetchCollection = async (siteId: string, collectionId: string) => {
  const { data } = await client.get(`/sites/v1/store/collections/${collectionId}`, {
    params: { siteId },
  })
  return collectionResponseSchema.parse(data).collection
}

export const createCollection = async (siteId: string, payload: CreateCollectionPayload) => {
  const { data } = await client.post('/sites/v1/store/collections', payload, {
    params: { siteId },
  })
  return collectionMutationResponseSchema.parse(data).collection
}

export const updateCollection = async (
  siteId: string,
  collectionId: string,
  payload: UpdateCollectionPayload,
) => {
  const { data } = await client.patch(`/sites/v1/store/collections/${collectionId}`, payload, {
    params: { siteId },
  })
  return collectionMutationResponseSchema.parse(data).collection
}

export const deleteCollection = async (siteId: string, collectionId: string) => {
  await client.delete(`/sites/v1/store/collections/${collectionId}`, {
    params: { siteId },
  })
}

export const fetchCollectionProducts = async (
  siteId: string,
  collectionId: string,
  params: { page?: number; limit?: number; search?: string } = {},
) => {
  const { data } = await client.get(`/sites/v1/store/collections/${collectionId}/products`, {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? 100,
      search: params.search?.trim() || undefined,
    },
  })
  return collectionProductsResponseSchema.parse(data)
}

export const addCollectionProduct = async (
  siteId: string,
  collectionId: string,
  productId: string,
) => {
  const { data } = await client.post(
    `/sites/v1/store/collections/${collectionId}/products`,
    { productId },
    { params: { siteId } },
  )
  return addCollectionProductResponseSchema.parse(data)
}

export const removeCollectionProduct = async (
  siteId: string,
  collectionId: string,
  productId: string,
) => {
  await client.delete(`/sites/v1/store/collections/${collectionId}/products/${productId}`, {
    params: { siteId },
  })
}

export const fetchCatalogProducts = async (
  siteId: string,
  params: { page?: number; limit?: number; search?: string } = {},
) => {
  const { data } = await client.get('/sites/v1/store/products', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? 50,
      search: params.search?.trim() || undefined,
    },
  })
  return catalogProductsResponseSchema.parse(data)
}

export const fetchProductsByIds = async (siteId: string, productIds: string[]) => {
  if (productIds.length === 0) return []
  const { data } = await client.post(
    '/sites/v1/store/products/by-ids',
    { productIds },
    { params: { siteId } },
  )
  return z
    .object({ products: z.array(collectionProductSchema) })
    .parse(data).products
}

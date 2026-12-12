import { z } from 'zod'
import {
  collectionProductSchema,
  paginationSchema,
  storeCollectionSchema,
} from './collections.schemas'

export const categoriesListResponseSchema = z.object({
  categories: z.array(storeCollectionSchema),
  pagination: paginationSchema,
})

export const categoryResponseSchema = z.object({
  category: storeCollectionSchema,
})

export const categoryMutationResponseSchema = z.object({
  success: z.boolean(),
  category: storeCollectionSchema,
})

export const categoryProductsResponseSchema = z.object({
  products: z.array(collectionProductSchema),
  pagination: paginationSchema,
})

export const syncCategoryProductsResponseSchema = z.object({
  success: z.boolean(),
  productCount: z.number(),
})

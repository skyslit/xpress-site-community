import { z } from 'zod'

export const storeCollectionSchema = z.object({
  _id: z.string(),
  title: z.string(),
  subtitle: z.string().optional().default(''),
  bannerImage: z
    .union([z.string(), z.null(), z.undefined()])
    .transform((v) => v ?? ''),
  productCount: z.number().optional().default(0),
  slug: z.string().optional(),
  createdAt: z.union([z.string(), z.date()]).transform((v) =>
    v instanceof Date ? v.toISOString() : String(v),
  ),
  updatedAt: z.union([z.string(), z.date()]).transform((v) =>
    v instanceof Date ? v.toISOString() : String(v),
  ),
})

export const paginationSchema = z.object({
  currentPage: z.number(),
  totalPages: z.number(),
  totalCount: z.number(),
  hasNextPage: z.boolean(),
  hasPrevPage: z.boolean(),
})

export const collectionsListResponseSchema = z.object({
  collections: z.array(storeCollectionSchema),
  pagination: paginationSchema,
})

export const collectionResponseSchema = z.object({
  collection: storeCollectionSchema,
})

export const collectionMutationResponseSchema = z.object({
  success: z.boolean(),
  collection: storeCollectionSchema,
})

export const collectionProductSchema = z.object({
  _id: z.string(),
  name: z.string(),
  description: z.string().optional(),
  price: z.number(),
  images: z.array(z.string()).optional().default([]),
  inStock: z.boolean().optional(),
  stockCount: z.number().optional(),
})

export type CollectionProduct = z.infer<typeof collectionProductSchema>

export const collectionProductsResponseSchema = z.object({
  products: z.array(collectionProductSchema),
  pagination: paginationSchema,
})

export const addCollectionProductResponseSchema = z.object({
  success: z.boolean(),
  relationId: z.string().optional(),
})

export const catalogProductsResponseSchema = z.object({
  products: z.array(collectionProductSchema),
  pagination: paginationSchema,
})

export const siteFileUploadResponseSchema = z.object({
  success: z.boolean(),
  fileId: z.string(),
  fileName: z.string(),
})

export const siteFileListItemSchema = z.object({
  id: z.string(),
  fileName: z.string(),
  cropCount: z.number(),
  bytes: z.number(),
  totalBytes: z.number(),
  uploadedAt: z
    .union([z.string(), z.date()])
    .optional()
    .transform((v) => {
      if (v == null) return undefined
      return v instanceof Date ? v.toISOString() : String(v)
    }),
})

export const siteFilesListResponseSchema = z.object({
  success: z.boolean(),
  files: z.array(siteFileListItemSchema),
  count: z.number(),
  pagination: paginationSchema,
})

export const siteFileCropsResponseSchema = z.object({
  success: z.boolean(),
  files: z.array(
    z.object({
      id: z.string(),
      fileName: z.string(),
      bytes: z.number(),
    }),
  ),
})

export const siteFilesDeleteResponseSchema = z.object({
  success: z.boolean(),
  deletedCount: z.number(),
})

export const stockPhotoSchema = z.object({
  id: z.number(),
  src: z.object({
    original: z.string(),
    large: z.string(),
    medium: z.string(),
  }),
  alt: z.string().optional(),
})

export const stockPhotosResponseSchema = z.object({
  photos: z.array(stockPhotoSchema),
})


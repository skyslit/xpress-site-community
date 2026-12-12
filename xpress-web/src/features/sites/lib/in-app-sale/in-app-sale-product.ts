import { z } from 'zod'

const productOptionSchema = z.object({
  slug: z.string(),
  title: z.string(),
  stock: z.number(),
  inStock: z.boolean(),
})

// Keep in sync with paginationSchema in collections.schemas.ts.
const paginationSchema = z.object({
  currentPage: z.number(),
  totalPages: z.number(),
  totalCount: z.number(),
  hasNextPage: z.boolean(),
  hasPrevPage: z.boolean(),
})

export const inAppSaleProductSchema = z.object({
  _id: z.string(),
  name: z.string(),
  productCode: z.string().optional(),
  price: z.number(),
  stockCount: z.number().optional(),
  images: z.array(z.string()).default([]),
  inStock: z.boolean(),
  isDigital: z.boolean().optional(),
  hasProductOptions: z.boolean().optional(),
  productOptions: z.array(productOptionSchema).optional(),
  productOptionTitle: z.string().optional(),
  isCustomisable: z.boolean().optional(),
  customisationRequired: z.boolean().optional(),
  customisationLabel: z.string().optional(),
})

export type InAppSaleProduct = z.infer<typeof inAppSaleProductSchema>

export const inAppSaleProductsListSchema = z.object({
  products: z.array(inAppSaleProductSchema),
  pagination: paginationSchema,
})

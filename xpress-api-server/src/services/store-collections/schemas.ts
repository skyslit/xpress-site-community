import { z } from 'zod'
import { serviceError } from '../store-coupons/schemas'

export { siteIdQuerySchema, serviceError } from '../store-coupons/schemas'

export const collectionIdParamSchema = z.object({
  collectionId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid collection id'),
})

export const productIdParamSchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product id'),
})

export const collectionsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
})

export const collectionProductsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  search: z.string().optional(),
})

export const createCollectionBodySchema = z.object({
  title: z.string().min(1, 'title is required'),
  subtitle: z.string().optional(),
  bannerImage: z.string().nullable().optional(),
  isFeatured: z.boolean().optional(),
  featureSortIndex: z.coerce.number().int().min(0).optional(),
})

export const updateCollectionBodySchema = z.object({
  title: z.string().min(1).optional(),
  subtitle: z.string().optional(),
  bannerImage: z.string().nullable().optional(),
  isFeatured: z.boolean().optional(),
  featureSortIndex: z.coerce.number().int().min(0).optional(),
})

export const addCollectionProductBodySchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product id'),
})

export type CreateCollectionBody = z.infer<typeof createCollectionBodySchema>
export type UpdateCollectionBody = z.infer<typeof updateCollectionBodySchema>

export function parseCreateCollectionBody(body: unknown): CreateCollectionBody {
  const parsed = createCollectionBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseUpdateCollectionBody(body: unknown): UpdateCollectionBody {
  const parsed = updateCollectionBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

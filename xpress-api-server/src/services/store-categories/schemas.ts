import { z } from 'zod'
import {
  addCollectionProductBodySchema,
  createCollectionBodySchema,
  updateCollectionBodySchema,
} from '../store-collections/schemas'
import { serviceError } from '../store-coupons/schemas'

export { siteIdQuerySchema, serviceError } from '../store-coupons/schemas'

export const categoryIdParamSchema = z.object({
  categoryId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid category id'),
})

export const productIdParamSchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product id'),
})

export const categoriesListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(20),
  search: z.string().optional(),
})

export const categoryProductsListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(50),
  search: z.string().optional(),
})

export const createCategoryBodySchema = createCollectionBodySchema

export const updateCategoryBodySchema = updateCollectionBodySchema

export const addCategoryProductBodySchema = addCollectionProductBodySchema

export type CreateCategoryBody = z.infer<typeof createCategoryBodySchema>
export type UpdateCategoryBody = z.infer<typeof updateCategoryBodySchema>

export { parseCreateCollectionBody as parseCreateCategoryBody } from '../store-collections/schemas'

export function parseUpdateCategoryBody(body: unknown): UpdateCategoryBody {
  const parsed = updateCategoryBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

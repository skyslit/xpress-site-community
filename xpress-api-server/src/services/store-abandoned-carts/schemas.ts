import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const ABANDONED_CART_IDLE_MS = 30 * 60 * 1000

export const listAbandonedCartsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
})

export const cartIdParamSchema = z.object({
  cartId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid Cart ID format'),
})

export type ListAbandonedCartsQuery = z.infer<typeof listAbandonedCartsQuerySchema>

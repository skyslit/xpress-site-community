import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const offerIdParamSchema = z.object({
  offerId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid offer id'),
})

export const listOffersQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  type: z.enum(['combo', 'buy_get']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
})

export type ListOffersQuery = z.infer<typeof listOffersQuerySchema>

const productLinePriceSchema = z.object({
  productId: z.string(),
  comboLinePrice: z.number(),
})

const offerInputSchema = z.object({
  type: z.enum(['combo', 'buy_get']),
  name: z.string(),
  productIds: z.array(z.string()),
  comboPrice: z.number(),
  comboPriceIncludesTax: z.boolean().optional(),
  productLinePrices: z.array(productLinePriceSchema).min(1),
  maxQuantityPerOrder: z.number().int().positive().nullable().optional(),
  maxOrderQuantity: z.number().int().positive().nullable().optional(),
  enabled: z.boolean().optional(),
  showEndCountdown: z.boolean().optional(),
  startsAt: z.union([z.string(), z.null()]).optional(),
  endsAt: z.union([z.string(), z.null()]).optional(),
})

export type OfferInput = z.infer<typeof offerInputSchema>

export type ServiceError = Error & { status: number }

export function serviceError(message: string, status: number): ServiceError {
  const err = new Error(message) as ServiceError
  err.status = status
  return err
}

export function parseOfferBody(body: unknown): OfferInput {
  if (!body || typeof body !== 'object' || !('offer' in body)) {
    throw serviceError('Expected { offer: { ... } }', 400)
  }
  const parsed = offerInputSchema.safeParse((body as { offer: unknown }).offer)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid offer payload', 400)
  }
  return parsed.data
}

const setOfferStatusBodySchema = z.object({
  enabled: z.boolean(),
})

export function parseSetOfferStatusBody(body: unknown): { enabled: boolean } {
  const parsed = setOfferStatusBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid status payload', 400)
  }
  return parsed.data
}

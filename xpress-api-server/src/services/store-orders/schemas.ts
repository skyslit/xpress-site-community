import { z } from 'zod'

export { siteIdQuerySchema } from '../store-coupons/schemas'

export const listOrdersQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  page: z.coerce.number().int().min(1).default(1),
  // Expo store landing / customer picker send limit=500–1000.
  limit: z.coerce.number().int().min(1).max(1000).default(20),
  orderStatus: z.string().optional(),
  paymentStatus: z.string().optional(),
  requestedCancellation: z
    .union([z.literal('true'), z.literal('false')])
    .optional()
    .transform((v) => v === 'true'),
  awaitingRefund: z
    .union([z.literal('true'), z.literal('false')])
    .optional()
    .transform((v) => v === 'true'),
  search: z.string().optional(),
  includeCounts: z
    .union([z.literal('true'), z.literal('false')])
    .optional()
    .transform((v) => v === 'true'),
})

export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>

export const orderStatisticsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  timeRange: z
    .enum(['today', 'week', 'month', 'year', 'custom'])
    .optional()
    .default('today'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
})

export type OrderStatisticsQuery = z.infer<typeof orderStatisticsQuerySchema>

export const orderIdParamSchema = z.object({
  orderId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid Order ID format'),
})

export const updateOrderStatusBodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId is required'),
  status: z
    .enum(['placed', 'confirmed', 'shipped', 'delivered', 'cancelled', 'refunded'])
    .optional(),
  paymentStatus: z
    .enum([
      'pending',
      'partially_paid',
      'paid',
      'failed',
      'refunded',
      'partially_refunded',
    ])
    .optional(),
})

export const rejectCancellationBodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId is required'),
  rejectionReason: z.string().min(1, 'Rejection reason is required'),
  rejectionReasonId: z.string().optional(),
})

export const patchOrderShippingBodySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId is required'),
  courier: z.string().nullable().optional(),
  trackingId: z.string().nullable().optional(),
})

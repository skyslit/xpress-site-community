import { z } from 'zod'

export { siteIdQuerySchema } from '../store-coupons/schemas'

export const siteAnalyticsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  summaryOnly: z.preprocess(
    (v) => v === true || v === 'true' || v === '1',
    z.boolean().default(false),
  ),
})

export type SiteAnalyticsQuery = z.infer<typeof siteAnalyticsQuerySchema>

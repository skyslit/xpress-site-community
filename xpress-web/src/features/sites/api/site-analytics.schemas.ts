import { z } from 'zod'

export const siteAnalyticsResponseSchema = z.object({
  uniqueSessions: z.number(),
  averageDurationInSeconds: z.number(),
  totalButtonClicks: z.number(),
  buttonClicks: z.array(
    z.object({
      payload: z.object({ event: z.string().optional() }).optional(),
    }),
  ),
  topVisitedPages: z.array(
    z.object({
      slug: z.string(),
      title: z.string().nullable(),
      count: z.number(),
      averageDuration: z.number(),
    }),
  ),
})

export type SiteAnalyticsResponse = z.infer<typeof siteAnalyticsResponseSchema>

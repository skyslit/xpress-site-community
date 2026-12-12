import { client } from '@/lib/http/client'
import {
  siteAnalyticsResponseSchema,
  type SiteAnalyticsResponse,
} from './site-analytics.schemas'

export const fetchSiteAnalytics = async (
  siteId: string,
  params: { startDate: string; endDate: string; summaryOnly?: boolean },
): Promise<SiteAnalyticsResponse> => {
  const { data } = await client.get('/sites/v1/analytics', {
    params: {
      siteId,
      startDate: params.startDate,
      endDate: params.endDate,
      summaryOnly: params.summaryOnly === true,
    },
  })
  return siteAnalyticsResponseSchema.parse(data)
}

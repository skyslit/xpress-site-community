import { client } from '@/lib/http/client'
import { sitesResponseSchema } from '@/features/auth/api/auth.schemas'
import { enrichSitesWithSlug, type Site } from '../lib/enrich-sites'
import {
  checkCanCreateResponseSchema,
  createdSiteResponseSchema,
  deleteSiteResponseSchema,
  type CreateStorePayload,
  type CreatedSite,
  type DeleteSiteBody,
} from './sites.schemas'

export const fetchSites = async (): Promise<Site[]> => {
  const { data } = await client.get('/auth/v1/sites')

  return enrichSitesWithSlug(sitesResponseSchema.parse(data).sites)
}

export const checkCanCreateSite = async () => {
  const { data } = await client.get('/sites/v1/check-can-create')
  return checkCanCreateResponseSchema.parse(data)
}

export const createStoreSite = async (payload: CreateStorePayload): Promise<CreatedSite> => {
  // Bootstrap (settings + demo catalog + home page) runs before response — allow longer than default 15s.
  const { data } = await client.post('/sites/v1/store', { payload }, { timeout: 60_000 })

  return createdSiteResponseSchema.parse(data)
}

export const deleteSite = async (siteId: string, body: DeleteSiteBody) => {
  const { data } = await client.post('/sites/v1/soft-delete', body, {
    params: { siteId },
  })
  return deleteSiteResponseSchema.parse(data)
}

export type { Site, CreateStorePayload, CreatedSite, DeleteSiteBody }

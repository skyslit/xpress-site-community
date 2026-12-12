import type { SitesResponse } from '@/features/auth/api/auth.schemas'

type ApiSite = SitesResponse['sites'][number]

export type Site = ApiSite & {
  slug: string | null
}

export const enrichSitesWithSlug = (sites: ApiSite[]): Site[] =>
  sites.map((site) => ({
    ...site,
    slug: site.slug ?? null,
  }))
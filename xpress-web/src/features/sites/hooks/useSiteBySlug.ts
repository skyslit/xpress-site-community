import type { Site } from '../api/sites.api'

export const findSiteBySlug = (
  sites: Site[] | undefined,
  slug: string | undefined,
): Site | undefined => {
  if (!slug || !sites) return undefined
  return sites.find((entry) => entry.slug === slug)
}

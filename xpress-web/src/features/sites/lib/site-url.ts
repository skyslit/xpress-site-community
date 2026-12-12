import type { SiteDomain } from '@/features/auth/api/auth.schemas'
import type { Site } from '@/features/sites/api/sites.api'
import { env } from '@/config/env'

export type { SiteDomain }

export type StoreUrlInput = {
  domains?: SiteDomain[]
}

function sanitizeDomains(domains: SiteDomain[] = []) {
  return domains
    .map((entry) => ({ ...entry, domain: entry.domain?.trim() ?? '' }))
    .filter((entry): entry is SiteDomain & { domain: string } => entry.domain.length > 0)
}

function toStoreUrlInput(site: Site | StoreUrlInput): StoreUrlInput {
  if ('siteId' in site) {
    return { domains: site.domains }
  }
  return site
}

/**
 * Self-hosted installs serve one storefront at a fixed URL (VITE_STORE_URL),
 * whatever domains the site record lists. Empty on the hosted product.
 */
function fixedStoreUrl(): string | null {
  return env.VITE_STORE_URL || null
}

function toStoreHttpsUrl(domain: string): string {
  return `https://${domain.replace(/\/$/, '')}`
}

/** Expo `getSiteStoreBaseUrl` — first configured domain. */
export function getStoreUrl(site: Site | StoreUrlInput | null | undefined): string | null {
  if (site == null) return null
  const fixed = fixedStoreUrl()
  if (fixed) return fixed
  const domain = sanitizeDomains(toStoreUrlInput(site).domains)[0]?.domain
  return domain ? toStoreHttpsUrl(domain) : null
}

/** Expo `getSiteOrigin` — custom domain preferred, else first domain. No platform fallback. */
export function getOrderOrigin(site: Site | StoreUrlInput | null | undefined): string | null {
  if (site == null) return null
  const fixed = fixedStoreUrl()
  if (fixed) return fixed
  const domains = sanitizeDomains(toStoreUrlInput(site).domains)
  const customDomain = domains.find((entry) => entry.type === 'custom')?.domain
  const domain = customDomain ?? domains[0]?.domain
  return domain ? toStoreHttpsUrl(domain) : null
}

/** Non-custom (platform) domain preferred, else first domain. */
export function getPlatformStoreUrl(site: Site | StoreUrlInput | null | undefined): string | null {
  if (site == null) return null
  const fixed = fixedStoreUrl()
  if (fixed) return fixed
  const domains = sanitizeDomains(toStoreUrlInput(site).domains)
  const domain =
    domains.find((entry) => entry.type !== 'custom')?.domain ?? domains[0]?.domain
  return domain ? toStoreHttpsUrl(domain) : null
}

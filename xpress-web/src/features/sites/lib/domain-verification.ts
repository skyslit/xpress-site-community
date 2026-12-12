import { parse } from 'tldts'

export type DomainVerifyResult = {
  domain: string
  isVerified: boolean
}

function getRelatedDomains(displayDomain: string): string[] {
  const normalized = displayDomain.trim().toLowerCase()
  const info = parse(normalized)
  const isSub = Boolean(info.subdomain) && !normalized.startsWith('www.')

  if (isSub) {
    return [normalized]
  }

  const apex = info.domain || (normalized.startsWith('www.') ? normalized.slice(4) : normalized)
  return [apex, `www.${apex}`]
}

/** Whether a custom domain entry (from site meta) is fully verified. */
export function isCustomDomainVerified(
  displayDomain: string,
  results: DomainVerifyResult[],
): boolean {
  if (results.length === 0) return false

  const related = getRelatedDomains(displayDomain)
  const matching = results.filter((r) => related.includes(r.domain.toLowerCase()))

  if (matching.length === 0) return false
  return matching.every((r) => r.isVerified)
}

export function areAllCustomDomainsVerified(
  customDomains: { domain: string }[],
  results: DomainVerifyResult[],
): boolean {
  if (customDomains.length === 0) return false
  return customDomains.every((entry) => isCustomDomainVerified(entry.domain, results))
}

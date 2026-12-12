import { parse } from 'tldts'
import { getAccessToken, getRefreshToken, getUserId } from '@/lib/auth/token-store'
import { getBaseDomain } from '@/lib/get-base-domain'

export type DomainRedirectResult =
  | { ok: true }
  | { ok: false; reason: 'missing_tokens' }

export const getDnsTargets = () =>
  getBaseDomain().includes('test')
    ? { cnameTarget: 'ep.xpress-test.in', aRecordIp: '152.42.157.137' }
    : { cnameTarget: 'ep.xpress.site', aRecordIp: '152.42.157.43' }

export const getCnameHost = (domain: string): string => {
  const normalized = domain.trim().toLowerCase()
  const subdomain = parse(normalized).subdomain
  return subdomain && !normalized.startsWith('www.') ? subdomain : 'www'
}

export const redirectToDomainCart = (options: {
  siteId: string
  returnTo: string
}): DomainRedirectResult => {
  const userId = getUserId()
  const accessToken = getAccessToken()
  const refreshToken = getRefreshToken()

  if (!userId || !accessToken || !refreshToken) {
    return { ok: false, reason: 'missing_tokens' }
  }

  const baseDomain = getBaseDomain()
  const params = new URLSearchParams({
    siteId: options.siteId,
    accessToken,
    refreshToken,
    redirectUri: options.returnTo,
    // Web-only; Expo never sets backUri so the domain cart page hides Back.
    backUri: options.returnTo,
  })

  window.location.href = `https://buy-domains.${baseDomain}/domain-cart?${params.toString()}`
  return { ok: true }
}

export const redirectToDomainRenewal = (options: {
  siteId: string
  domain: string
  returnTo: string
}): void => {
  const baseDomain = getBaseDomain()
  const params = new URLSearchParams({
    siteId: options.siteId,
    domain: options.domain,
    redirectUri: options.returnTo,
  })

  window.location.href = `https://payments.${baseDomain}/domain/renewal?${params.toString()}`
}

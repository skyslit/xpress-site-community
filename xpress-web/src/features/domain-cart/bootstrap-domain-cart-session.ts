import { applySession } from '@/lib/http/refresh'

export type DomainCartUrlParams = {
  siteId: string
  accessToken: string
  refreshToken: string
  redirectUri: string
  backUri: string
}

export const readDomainCartUrlParams = (
  search: URLSearchParams,
): DomainCartUrlParams => ({
  siteId: search.get('siteId')?.trim() ?? '',
  accessToken: search.get('accessToken')?.trim() ?? '',
  refreshToken: search.get('refreshToken')?.trim() ?? '',
  redirectUri: search.get('redirectUri')?.trim() ?? '',
  backUri: search.get('backUri')?.trim() ?? '',
})

/** Applies query tokens when present. */
export const bootstrapDomainCartSession = (
  params: Pick<DomainCartUrlParams, 'accessToken' | 'refreshToken'>,
) => {
  if (!params.accessToken || !params.refreshToken) return
  applySession(params.accessToken, params.refreshToken)
}

import { applySession } from '@/lib/http/refresh'

export type PlansPageMode = 'change_plan' | 'renew'

export type PlansUrlParams = {
  siteId: string
  userId: string
  accessToken: string
  refreshToken: string
  redirectUri: string
  backUri: string
  mode: PlansPageMode | null
  context: string
  countryCode: string
}

export const readPlansUrlParams = (
  search: string | URLSearchParams = window.location.search,
): PlansUrlParams => {
  const params =
    typeof search === 'string' ? new URLSearchParams(search) : search

  const mode = params.get('mode')?.trim()
  return {
    siteId: params.get('siteId')?.trim() ?? '',
    userId: params.get('userId')?.trim() ?? '',
    accessToken: params.get('accessToken')?.trim() ?? '',
    refreshToken: params.get('refreshToken')?.trim() ?? '',
    redirectUri: params.get('redirectUri')?.trim() || '/',
    backUri: params.get('backUri')?.trim() ?? '',
    mode: mode === 'change_plan' || mode === 'renew' ? mode : null,
    context: params.get('context')?.trim() ?? '',
    countryCode: params.get('countryCode')?.trim().toUpperCase() ?? '',
  }
}

/** Applies query tokens when present. Returns whether a session was applied. */
export const bootstrapPlansSession = (
  params: Pick<PlansUrlParams, 'accessToken' | 'refreshToken'>,
): boolean => {
  if (!params.accessToken || !params.refreshToken) {
    return false
  }
  applySession(params.accessToken, params.refreshToken)
  return true
}

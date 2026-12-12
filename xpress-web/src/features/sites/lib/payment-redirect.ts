import { getAccessToken, getRefreshToken, getUserId } from '@/lib/auth/token-store'
import { getBaseDomain } from '@/lib/get-base-domain'
import { PATHS } from '@/app/router/paths'

export type PaymentPageMode = 'renew' | 'change_plan'

export type PaymentRedirectOptions = {
  siteId: string
  mode?: PaymentPageMode
  returnTo?: string
  countryCode?: string | null
}

export type PaymentRedirectResult =
  | { ok: true }
  | { ok: false; reason: 'missing_tokens' }

export const getCurrentReturnPath = (): string =>
  `${window.location.pathname}${window.location.search}`

export const redirectToPlansPayment = (
  options: PaymentRedirectOptions,
): PaymentRedirectResult => {
  const userId = getUserId()
  const accessToken = getAccessToken()
  const refreshToken = getRefreshToken()

  if (!userId || !accessToken || !refreshToken) {
    return { ok: false, reason: 'missing_tokens' }
  }

  const { siteId, mode, returnTo, countryCode } = options

  const callbackUrl = new URL(`${window.location.origin}${PATHS.createCallback}`)
  callbackUrl.searchParams.set('siteId', siteId)
  if (returnTo) callbackUrl.searchParams.set('returnTo', returnTo)

  const params = new URLSearchParams({
    redirectUri: callbackUrl.toString(),
    userId,
    accessToken,
    refreshToken,
    siteId,
  })
  if (mode) params.set('mode', mode)
  if (countryCode?.trim()) params.set('countryCode', countryCode.trim().toUpperCase())

  params.set(
    'backUri',
    returnTo?.startsWith('/') ? `${window.location.origin}${returnTo}` : window.location.href,
  )

  window.location.href = `https://plans.${getBaseDomain()}/plans?${params.toString()}`
  return { ok: true }
}

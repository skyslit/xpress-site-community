import { getInitialsFromName } from '@/lib/initials'
import type { VerifyOtpResponse, WhoamiResponse } from './auth.schemas'

/**
 * The one shape the app knows about.
 *
 * verify-otp-v2 and /whoami return genuinely different objects (`_id` vs
 * `userId`, feature flags vs names). Since login seeds the cache and a window
 * refocus refetches it, storing either raw response under the same query key
 * would silently change its shape mid-session. Both go through toSession first.
 *
 * defaultSite and the feature flags are intentionally absent: /whoami cannot
 * supply them, so promising them here would be a lie. Site data comes from the
 * sites query instead.
 */
export type Session = {
  userId: string
  email: string
  firstName: string | null
  lastName: string | null
  roles: string[]
}

export const toSessionFromWhoami = (response: WhoamiResponse): Session => ({
  userId: response.userId,
  email: response.email,
  firstName: response.firstName,
  lastName: response.lastName,
  roles: response.roles,
})

export const toSessionFromLogin = (response: VerifyOtpResponse): Session => ({
  userId: response.user._id,
  email: response.user.email,
  // verify-otp-v2 carries no name fields; /whoami fills them in on next fetch.
  firstName: null,
  lastName: null,
  roles: response.user.roles,
})

export const displayName = (session: Session): string => {
  const full = [session.firstName, session.lastName].filter(Boolean).join(' ').trim()
  return full || session.email
}

export const initials = (session: Session): string => {
  const name = [session.firstName, session.lastName].filter(Boolean).join(' ').trim()
  return getInitialsFromName(name, session.email.charAt(0).toUpperCase() || '?')
}

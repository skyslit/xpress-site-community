import { STORAGE_KEYS } from '@/config/constants'
import { decodeJwt } from './jwt'

/**
 * The access token is deliberately module state and never touches disk: an XSS
 * payload can read anything in localStorage, so the short-lived credential stays
 * in memory where it dies with the tab.
 *
 * This is not React state on purpose. The axios interceptor has to read the
 * token synchronously from outside the component tree.
 */
let accessToken: string | null = null

/**
 * Components need to re-render when the refresh token appears or disappears, so
 * the store is observable. Reading localStorage directly during render would be
 * an impure read that React has no way to invalidate.
 */
const listeners = new Set<() => void>()

const notify = () => {
  listeners.forEach((listener) => listener())
}

export const subscribeToTokens = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const getAccessToken = () => accessToken

export const setAccessToken = (token: string | null) => {
  accessToken = token
}

/** The user id the API wants echoed back on /logout. */
export const getUserId = (): string | null => {
  if (!accessToken) return null
  return decodeJwt(accessToken)?.userId ?? null
}

/** Use in authenticated handlers where a missing user id is a bug. */
export const requireUserId = (): string => {
  const userId = getUserId()
  if (!userId) {
    throw new Error('Expected an authenticated user')
  }
  return userId
}

/**
 * The refresh token has to survive a reload to keep the user signed in, so it
 * lives in localStorage. It is the one credential we accept that trade-off for.
 */
export const getRefreshToken = (): string | null => {
  try {
    return localStorage.getItem(STORAGE_KEYS.refreshToken)
  } catch {
    // Safari private mode and hardened browser settings can throw here.
    return null
  }
}

export const setRefreshToken = (token: string | null) => {
  try {
    if (token) {
      localStorage.setItem(STORAGE_KEYS.refreshToken, token)
    } else {
      localStorage.removeItem(STORAGE_KEYS.refreshToken)
    }
  } catch {
    // Losing persistence degrades to a session-only login rather than breaking.
  }

  notify()
}

export const hasRefreshToken = () => Boolean(getRefreshToken())

export const setTokens = (access: string | null, refresh?: string | null) => {
  setAccessToken(access)
  if (refresh !== undefined) setRefreshToken(refresh)
}

export const clearTokens = () => {
  setAccessToken(null)
  setRefreshToken(null)
}

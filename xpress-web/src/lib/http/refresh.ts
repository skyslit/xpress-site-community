import axios from 'axios'
import { apiBaseUrl } from '@/config/env'
import { REFRESH_LOCK, TIMINGS } from '@/config/constants'
import { msUntilExpiry } from '@/lib/auth/jwt'
import { getRefreshToken, setTokens } from '@/lib/auth/token-store'

/**
 * Deliberately not the shared client: the refresh call must never pass through
 * the 401 interceptor, or a failing refresh would recurse into itself.
 */
const bareClient = axios.create({
  baseURL: apiBaseUrl,
  timeout: TIMINGS.requestTimeoutMs,
  headers: { 'Content-Type': 'application/json' },
})

const requestNewTokens = async (): Promise<string | null> => {
  const refreshToken = getRefreshToken()
  if (!refreshToken) return null

  try {
    const { data } = await bareClient.post<{ accessToken: string; refreshToken?: string }>(
      '/auth/v1/login/refresh-token-v2',
      {
        refreshToken,
        /**
         * The endpoint rotates the refresh token by default. Two tabs refreshing
         * at once would then leave the loser holding an invalidated token and
         * being signed out, so we keep the refresh token stable for its 7-day life
         * and only mint a new access token.
         */
        onlyGenerateAccessToken: true,
      },
    )

    applySession(data.accessToken, data.refreshToken ?? refreshToken)
    return data.accessToken
  } catch {
    // A failed refresh is an answer, not an exception: the caller signs the user out.
    return null
  }
}

/**
 * Web Locks makes the refresh single-flight across every tab on the origin, not
 * just within this one. Without it, restoring a window of five tabs fires five
 * refreshes at once.
 */
const withCrossTabLock = <T>(run: () => Promise<T>): Promise<T> => {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(REFRESH_LOCK, run) as Promise<T>
  }
  return run()
}

let inFlight: Promise<string | null> | null = null

/** Concurrent callers share one refresh and all resume on its result. */
export const refreshAccessToken = (): Promise<string | null> => {
  inFlight ??= withCrossTabLock(requestNewTokens).finally(() => {
    inFlight = null
  })

  return inFlight
}

let proactiveTimer: ReturnType<typeof setTimeout> | null = null

const cancelProactiveRefresh = () => {
  if (proactiveTimer) clearTimeout(proactiveTimer)
  proactiveTimer = null
}

/**
 * Refreshing shortly before expiry means a user never eats the latency of a
 * 401-then-retry round trip mid-interaction.
 */
const scheduleProactiveRefresh = (accessToken: string) => {
  cancelProactiveRefresh()

  const remaining = msUntilExpiry(accessToken)
  if (remaining === null) return

  const delay = Math.max(remaining - TIMINGS.refreshSkewMs, 0)
  proactiveTimer = setTimeout(() => {
    void refreshAccessToken()
  }, delay)
}

/** Single entry point for storing a new token pair, so scheduling is never missed. */
export const applySession = (accessToken: string, refreshToken?: string | null) => {
  setTokens(accessToken, refreshToken)
  scheduleProactiveRefresh(accessToken)
}

export const stopSessionTimers = () => {
  cancelProactiveRefresh()
}

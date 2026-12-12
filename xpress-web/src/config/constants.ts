/** Namespaced so the key cannot collide with anything else on the origin. */
export const STORAGE_KEYS = {
  refreshToken: 'xpress.web.rt',
} as const

export const AUTH_CHANNEL = 'xpress-auth'

/** Named lock so a token refresh is single-flight across every open tab. */
export const REFRESH_LOCK = 'xpress-auth-refresh'

export const TIMINGS = {
  /** Requests give up well before a user would. */
  requestTimeoutMs: 15_000,
  /** Refresh this far ahead of the access token's exp so no request ever races it. */
  refreshSkewMs: 60_000,
  /**
   * The server allows 7 OTP emails per 15 minutes per address. Expo has no
   * cooldown at all, which lets an impatient user lock themselves out; this does.
   */
  resendCooldownMs: 30_000,
  sessionStaleTimeMs: 5 * 60_000,
  /** Network-queue retries after the first transport failure (bounded recovery). */
  networkRetryMaxAttempts: 10,
  networkRetryBaseDelayMs: 1_000,
  networkRetryMaxDelayMs: 8_000,
  networkRetryJitterMs: 250,
} as const

export const OTP_LENGTH = 6

import { ApiError, apiErrorMessage } from '@/lib/http/errors'

/**
 * xpress-defense returns technically accurate but unfriendly strings. These
 * rewrites keep the meaning and add the recovery action, which the raw messages
 * omit. Anything unrecognised passes through, so a new server message is still
 * shown rather than swallowed.
 */
const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    // "Token usage limit reached. Please request a new OTP."
    match: /usage limit reached/i,
    message: 'Too many incorrect attempts. Request a new code to continue.',
  },
  {
    match: /rate|too many requests/i,
    message: 'Too many codes requested. Please wait a few minutes and try again.',
  },
  {
    match: /expired/i,
    message: 'That code has expired. Request a new one to continue.',
  },
  {
    match: /blocked/i,
    message: 'This account cannot sign in. Please contact support.',
  },
]

export const authErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}

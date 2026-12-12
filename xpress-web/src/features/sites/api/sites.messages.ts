import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    match: /subscription required/i,
    message: 'Subscribe to create your store, then return here to continue.',
  },
  {
    match: /pincode is not valid/i,
    message: 'That Pincode is not valid. Check it and try again.',
  },
  {
    match: /phone must be a valid/i,
    message: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
  },
]

export const sitesErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}

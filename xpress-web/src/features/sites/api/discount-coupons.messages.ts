import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    match: /this code already exists/i,
    message: 'That coupon code is already in use. Choose a different code.',
  },
  {
    match: /invalid coupon code/i,
    message: 'Enter a valid coupon code (letters and numbers only, up to 20 characters).',
  },
  {
    match: /percentage must be/i,
    message: 'Percentage discount must be 100 or less.',
  },
  {
    match: /select at least one category/i,
    message: 'Select at least one category for this coupon.',
  },
  {
    match: /coupon not found/i,
    message: 'This coupon may have been removed.',
  },
]

export const discountCouponsErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}

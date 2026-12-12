import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string }> = [
  {
    match: /at least one delivery option/i,
    message: 'Keep at least one domestic delivery option.',
  },
  {
    match: /primary delivery option cannot be disabled/i,
    message: 'You cannot deactivate the primary delivery option.',
  },
  {
    match: /invalid email or password/i,
    message: 'Invalid Shiprocket email or password.',
  },
  {
    match: /orders module/i,
    message: 'Enable the Orders module in your Shiprocket API settings.',
  },
  {
    match: /settings module/i,
    message: 'Enable the Settings module in your Shiprocket API settings.',
  },
  {
    match: /courier module/i,
    message: 'Enable the Courier module in your Shiprocket API settings.',
  },
  {
    match: /pincode/i,
    message: 'Enter a valid 6-digit pincode.',
  },
]

export const deliverySettingsErrorMessage = (error: unknown, fallback: string): string => {
  const message = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return message
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  return rewrite ? rewrite.message : message
}

export const shiprocketErrorMessage = (result: { errors: string[] }): string => {
  if (result.errors.length === 0) return 'Shiprocket connection failed. Check your credentials.'
  const combined = result.errors.join('. ')
  const rewrite = REWRITES.find(({ match }) => match.test(combined))
  return rewrite ? rewrite.message : combined
}

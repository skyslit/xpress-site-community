import { ApiError, apiErrorMessage } from '@/lib/http/errors'

const REWRITES: Array<{ match: RegExp; message: string; title: string }> = [
  {
    match: /at least one payment method must be enabled/i,
    message: 'At least one payment method must be enabled.',
    title: 'Payment method required',
  },
  {
    match: /online payment method must be enabled to use COD pre-payment/i,
    message: 'Enable an online payment method before turning on COD pre-payment.',
    title: 'Online payment required',
  },
  {
    match: /valid UPI ID/i,
    message: 'Enter a valid UPI ID or phone number (3–50 characters).',
    title: 'Invalid UPI ID',
  },
  {
    match: /popup blocked/i,
    message: 'Allow popups for this site, then try connecting again.',
    title: 'Popup blocked',
  },
]

/** Title + description for informative modals. */
export const paymentMethodsAlertContent = (
  error: unknown,
  fallback: string,
): { title: string; description: string } => {
  const description = apiErrorMessage(error, fallback)
  if (!(error instanceof ApiError) || error.isNetworkError || !error.serverMessage) {
    return { title: 'Something went wrong', description }
  }

  const rewrite = REWRITES.find(({ match }) => match.test(error.serverMessage!))
  if (rewrite) return { title: rewrite.title, description: rewrite.message }
  return { title: 'Something went wrong', description }
}

export const paymentMethodsErrorMessage = (error: unknown, fallback: string): string =>
  paymentMethodsAlertContent(error, fallback).description

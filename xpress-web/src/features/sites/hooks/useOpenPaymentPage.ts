import { useState } from 'react'
import { redirectToPlansPayment, type PaymentPageMode } from '../lib/payment-redirect'
import { updateSiteLiveStatus } from '../api/subscription.api'
import type { Site } from '../api/sites.api'
import { getSiteCountry } from '../data/countries'

type OpenPaymentOptions = {
  site: Site
  mode?: PaymentPageMode
  markLiveBeforePayment?: boolean
  returnTo?: string
}

export const useOpenPaymentPage = () => {
  const [isOpening, setIsOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const openPaymentPage = async ({
    site,
    mode,
    markLiveBeforePayment = false,
    returnTo,
  }: OpenPaymentOptions): Promise<boolean> => {
    setError(null)
    setIsOpening(true)

    try {
      if (markLiveBeforePayment) {
        try {
          await updateSiteLiveStatus(site.siteId)
        } catch {
          // Match Expo: still open checkout if live-status update fails.
        }
      }

      const result = redirectToPlansPayment({
        siteId: site.siteId,
        mode,
        returnTo,
        countryCode: getSiteCountry(site).countryCode,
      })
      if (!result.ok) {
        setError('Your session expired. Sign in again and retry checkout.')
        return false
      }

      return true
    } finally {
      setIsOpening(false)
    }
  }

  return { openPaymentPage, isOpening, error }
}

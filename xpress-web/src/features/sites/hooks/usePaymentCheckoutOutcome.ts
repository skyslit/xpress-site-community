import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { SubscriptionState } from '../api/subscription.api'
import {
  isCheckoutSuccessVerified,
  shouldShowPaymentFailedModal,
  shouldShowRenewNowModal,
} from '../lib/subscription-helpers'

type UsePaymentCheckoutOutcomeOptions = {
  siteId: string
  subscription: SubscriptionState | undefined
}

export const usePaymentCheckoutOutcome = ({
  siteId,
  subscription,
}: UsePaymentCheckoutOutcomeOptions) => {
  const [searchParams, setSearchParams] = useSearchParams()
  const [showSuccessModal, setShowSuccessModal] = useState(false)
  const [showFailedModal, setShowFailedModal] = useState(false)
  const [showRenewNowModal, setShowRenewNowModal] = useState(false)
  const [failedModalDismissed, setFailedModalDismissed] = useState(false)
  const [renewNowDismissed, setRenewNowDismissed] = useState(false)

  useEffect(() => {
    setShowFailedModal(false)
    setShowRenewNowModal(false)
    setFailedModalDismissed(false)
    setRenewNowDismissed(false)
  }, [siteId])

  useEffect(() => {
    if (searchParams.get('checkoutSuccess') !== '1' || !subscription) return
    if (!isCheckoutSuccessVerified(subscription)) return

    setShowSuccessModal(true)
    const next = new URLSearchParams(searchParams)
    next.delete('checkoutSuccess')
    setSearchParams(next, { replace: true })
  }, [searchParams, setSearchParams, subscription])

  useEffect(() => {
    if (!subscription || failedModalDismissed) return

    if (shouldShowPaymentFailedModal(subscription)) setShowFailedModal(true)
  }, [subscription, failedModalDismissed])

  useEffect(() => {
    if (!subscription || renewNowDismissed) return

    if (shouldShowRenewNowModal(subscription)) setShowRenewNowModal(true)
  }, [subscription, renewNowDismissed])

  return {
    showSuccessModal,
    showFailedModal,
    showRenewNowModal,
    closeSuccessModal: () => setShowSuccessModal(false),
    closeFailedModal: () => {
      setFailedModalDismissed(true)
      setShowFailedModal(false)
    },
    closeRenewNowModal: () => {
      setRenewNowDismissed(true)
      setShowRenewNowModal(false)
    },
  }
}

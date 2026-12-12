import type { ReactNode } from 'react'
import type { Site } from '../../api/sites.api'
import { useAppConfig } from '@/features/config/hooks/useAppConfig'
import { useSession } from '@/features/auth/hooks/useSession'
import { isSiteOwner } from '@/features/sites/lib/site-capabilities'
import { useSubscriptionState } from '../../hooks/useSubscriptionState'
import { usePaymentCheckoutOutcome } from '../../hooks/usePaymentCheckoutOutcome'
import { SiteLaunchWelcomeModal } from '../../components/payment/SiteLaunchWelcomeModal'
import { SubscriptionExpiredOverlay } from '../../components/payment/SubscriptionExpiredOverlay'
import { PaymentSuccessModal } from '../../components/payment/PaymentSuccessModal'
import { PaymentFailedModal } from '../../components/payment/PaymentFailedModal'
import { RenewNowModal } from '../../components/payment/RenewNowModal'
import { shouldShowExpiredOverlay } from '../../lib/subscription-helpers'

type SiteSubscriptionShellProps = {
  site: Site
  children: ReactNode
}

export const SiteSubscriptionShell = ({ site, children }: SiteSubscriptionShellProps) => {
  const { enableSiteTrialMode } = useAppConfig()
  const { session } = useSession()
  const { data: subscription } = useSubscriptionState(site.siteId)
  const isOwner = isSiteOwner(site.roles)

  const {
    showSuccessModal,
    showFailedModal,
    showRenewNowModal,
    closeSuccessModal,
    closeFailedModal,
    closeRenewNowModal,
  } = usePaymentCheckoutOutcome({ siteId: site.siteId, subscription })

  const showExpiredOverlay = shouldShowExpiredOverlay(subscription, session?.roles)

  return (
    <div className="flex min-h-full flex-1 flex-col">
      {isOwner && site.siteLaunched === false && (!enableSiteTrialMode || subscription) && (
        <SiteLaunchWelcomeModal
          key={site.siteId}
          site={site}
          enableSiteTrialMode={enableSiteTrialMode}
          isTrialMode={subscription?.isTrialMode ?? false}
        />
      )}

      {showExpiredOverlay && subscription ? (
        <SubscriptionExpiredOverlay
          site={site}
          isTrialExpired={subscription.isTrialExpired}
          subscriptionStatus={subscription.subscriptionStatus}
          currentEnd={subscription.customer?.subscription?.current_end}
        />
      ) : null}

      <PaymentSuccessModal open={isOwner && showSuccessModal} onClose={closeSuccessModal} />
      <PaymentFailedModal
        site={site}
        open={isOwner && showFailedModal}
        onClose={closeFailedModal}
      />
      <RenewNowModal
        site={site}
        open={isOwner && showRenewNowModal}
        onClose={closeRenewNowModal}
      />

      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </div>
  )
}

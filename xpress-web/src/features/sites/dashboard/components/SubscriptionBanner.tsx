import { ZapIcon, ClockIcon, TriangleAlertIcon, ArrowRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FormBanner } from '@/components/common/FormBanner'
import { cn } from '@/lib/utils'
import { useSession } from '@/features/auth/hooks/useSession'
import { isSiteOwner } from '@/features/sites/lib/site-capabilities'
import type { Site } from '../../api/sites.api'
import { useOpenPaymentPage } from '../../hooks/useOpenPaymentPage'
import { useSubscriptionState } from '../../hooks/useSubscriptionState'
import { getCurrentReturnPath } from '../../lib/payment-redirect'
import {
  TRIAL_DAYS,
  formatExpiredAgo,
  formatExpiresIn,
  getSubscriptionBannerType,
  shouldShowExpiredOverlay,
  type SubscriptionBannerType,
} from '../../lib/subscription-helpers'
import { getSiteCountry } from '../../data/countries'
import { getPlanPrice } from '../../lib/billing-plan-price'

type BannerKind = Exclude<SubscriptionBannerType, null>

function TrialDots({ daysRemaining }: { daysRemaining: number }) {
  return (
    <div className="flex items-center gap-1" aria-hidden="true">
      {Array.from({ length: TRIAL_DAYS }).map((_, i) => (
        <span
          key={i}
          className={cn(
            'inline-block h-1.5 w-5 rounded-full',
            i < daysRemaining ? 'bg-accent' : 'bg-accent/20',
          )}
        />
      ))}
    </div>
  )
}

function getCopy(
  type: BannerKind,
  daysRemaining: number,
  expiryInDays: number,
  expiredAgoInDays: number,
  litePriceLabel: string,
) {
  if (type === 'trial') {
    const isLastDay = daysRemaining <= 1
    return {
      isLastDay,
      title: isLastDay
        ? 'Last day of your free trial'
        : `${daysRemaining} days left in your free trial`,
      description: isLastDay
        ? `Subscribe from ${litePriceLabel}/month to keep your website live after today.`
        : `Subscribe for ${litePriceLabel} now to keep your site live.`,
      cta: 'Upgrade',
    }
  }

  if (type === 'expiring_soon') {
    return {
      title: `Subscription expires ${formatExpiresIn(expiryInDays)}`,
      description: 'Renew now to keep your site live.',
      cta: 'Renew',
    }
  }

  if (type === 'payment_failed') {
    return {
      title: 'Auto pay has failed',
      description: 'Pay now to keep your site live.',
      cta: 'Pay now',
    }
  }

  return {
    title: `Subscription expired ${formatExpiredAgo(expiredAgoInDays)}`,
    description: 'Renew immediately to keep your site live.',
    cta: 'Renew',
  }
}

type SubscriptionBannerProps = {
  site: Site
}

export function SubscriptionBanner({ site }: SubscriptionBannerProps) {
  const { session } = useSession()
  const { data: subscription, isPending } = useSubscriptionState(site.siteId)
  const { openPaymentPage, isOpening, error } = useOpenPaymentPage()

  if (!isSiteOwner(site.roles)) return null
  if (isPending || !subscription) return null
  if (shouldShowExpiredOverlay(subscription, session?.roles)) return null

  const type = getSubscriptionBannerType(subscription)
  if (!type) return null

  const daysRemaining = subscription.trialDaysRemaining ?? 0
  const litePriceLabel = getPlanPrice('lite', getSiteCountry(site).countryCode).label
  const { isLastDay = false, title, description, cta } = getCopy(
    type,
    daysRemaining,
    subscription.expiryInDays ?? 0,
    subscription.expiredAgoInDays ?? 0,
    litePriceLabel,
  )

  const isTrial = type === 'trial'
  const isExpiringSoon = type === 'expiring_soon'
  const isDanger = type === 'expired' || type === 'payment_failed'

  return (
    <div className="shrink-0" role="status" aria-live="polite">
      <div
        className={cn(
          'flex items-center gap-3 border-b px-4 py-3.5',
          isTrial && !isLastDay && 'border-accent/20 bg-accent/5 dark:bg-accent/9',
          isTrial && isLastDay && 'border-accent/30 bg-accent/9 dark:bg-accent/14',
          isExpiringSoon && 'border-warning/25 bg-warning/6 dark:bg-warning/10',
          isDanger && 'border-danger-border bg-danger-bg',
        )}
      >
        <div
          className={cn(
            'flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
            isTrial && 'bg-accent/10 text-accent',
            isExpiringSoon && 'bg-warning/10 text-warning',
            isDanger && 'bg-destructive/10 text-destructive',
          )}
        >
          {isTrial ? (
            <ZapIcon className="h-3.5 w-3.5" aria-hidden="true" />
          ) : isExpiringSoon ? (
            <ClockIcon className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <TriangleAlertIcon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <div className="flex items-center gap-2">
            {isTrial && <TrialDots daysRemaining={daysRemaining} />}
            <span
              className={cn(
                'text-sm font-semibold leading-none',
                isTrial && 'text-accent',
                isExpiringSoon && 'text-warning',
                isDanger && 'text-danger-foreground',
              )}
            >
              {title}
            </span>
          </div>
          <span className="hidden text-sm leading-none text-muted-foreground sm:inline">
            {description}
          </span>
        </div>

        <Button
          size="sm"
          variant={isTrial ? 'accent' : isDanger ? 'destructive' : 'default'}
          loading={isOpening}
          onClick={() =>
            openPaymentPage({
              site,
              mode: 'renew',
              returnTo: getCurrentReturnPath(),
            })
          }
          className={cn(
            'shrink-0 gap-1.5 rounded-full px-4 font-semibold shadow-sm',
            isExpiringSoon && 'bg-warning text-warning-foreground hover:bg-warning/90',
          )}
        >
          {cta}
          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
      </div>

      {error && (
        <FormBanner message={error} className="rounded-none border-x-0 border-t-0" />
      )}
    </div>
  )
}

import { useNavigate } from 'react-router-dom'
import { InfoIcon, LockIcon, LogOutIcon, MessageCircleIcon, XIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription } from '@/components/ui/alert'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { FormBanner } from '@/components/common/FormBanner'
import { PATHS } from '@/app/router/paths'
import { useLogout } from '@/features/auth/hooks/useAuthMutations'
import { useSession } from '@/features/auth/hooks/useSession'
import { isSiteOwner } from '@/features/sites/lib/site-capabilities'
import { SUPPORT_WHATSAPP_URL } from '@/features/sites/lib/support'
import type { Site } from '../../api/sites.api'
import { useOpenPaymentPage } from '../../hooks/useOpenPaymentPage'
import { getCurrentReturnPath } from '../../lib/payment-redirect'

function formatExpiredOn(currentEnd: number | null | undefined): string | null {
  if (!currentEnd) return null
  return new Date(currentEnd * 1000).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

type SubscriptionExpiredOverlayProps = {
  site: Site
  isTrialExpired: boolean
  subscriptionStatus: string | null | undefined
  currentEnd: number | null | undefined
}

export const SubscriptionExpiredOverlay = ({
  site,
  isTrialExpired,
  subscriptionStatus,
  currentEnd,
}: SubscriptionExpiredOverlayProps) => {
  const navigate = useNavigate()
  const { session } = useSession()
  const logout = useLogout()
  const { openPaymentPage, isOpening, error } = useOpenPaymentPage()
  const isOwner = isSiteOwner(site.roles)
  const expiredOn = formatExpiredOn(currentEnd)
  const showSubtitle = subscriptionStatus !== 'halted'
  const subtitle = isTrialExpired
    ? 'Your free trial has ended'
    : expiredOn
      ? `Expired on ${expiredOn}`
      : 'Your subscription has expired'
  const description =
    [showSubtitle ? subtitle : null, session?.email].filter(Boolean).join(' · ') ||
    subtitle

  const lockMessage = isOwner
    ? isTrialExpired
      ? 'Your free trial has ended. Your site is currently inaccessible. Subscribe now to restore access and keep your site live.'
      : 'Your subscription has ended. Your site is currently inaccessible and all features have been disabled.'
    : isTrialExpired
      ? "This site's free trial has ended and it is currently inaccessible. Ask the site owner to subscribe to restore access."
      : "This site's subscription has ended and it is currently inaccessible. Ask the site owner to renew to restore access."

  const noteMessage = isOwner
    ? isTrialExpired
      ? "All your data is safe. Subscribe to unlock your site and keep everything you've built."
      : 'All your data is safe and will be restored once payment is completed.'
    : 'All site data is safe. Only the site owner can renew the subscription.'

  const handleClose = () => navigate(PATHS.sites)

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSettled: () => {
        toast.success('Signed out')
      },
    })
  }

  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[90vh] flex-col overflow-hidden"
        onEscapeKeyDown={(event) => {
          event.preventDefault()
          handleClose()
        }}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-4 right-4 z-10"
          onClick={handleClose}
          aria-label="Close"
        >
          <XIcon aria-hidden="true" />
        </Button>

        <DialogHeader className="shrink-0 pr-8">
          <DialogTitle>{isTrialExpired ? 'Trial Expired' : 'Subscription Expired'}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="min-h-0 space-y-4 overflow-y-auto pb-6">
          <div className="flex justify-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10">
              <LockIcon className="size-8 text-destructive" aria-hidden="true" />
            </div>
          </div>

          <Alert variant="destructive">
            <AlertDescription>{lockMessage}</AlertDescription>
          </Alert>

          {isOwner ? (
            <div className="space-y-2 rounded-lg border border-border p-4 text-sm">
              <p className="font-medium text-foreground">
                {isTrialExpired ? 'To get access:' : 'To restore access:'}
              </p>
              <ul className="list-inside list-disc space-y-1 text-muted-foreground">
                <li>
                  {isTrialExpired
                    ? 'Choose a plan and complete the payment'
                    : 'Renew your subscription by selecting a plan'}
                </li>
                <li>Complete the payment process</li>
                <li>
                  {isTrialExpired
                    ? 'Your site will be live right away'
                    : 'Your site will be restored immediately'}
                </li>
              </ul>
            </div>
          ) : null}

          <Alert>
            <InfoIcon aria-hidden="true" />
            <AlertDescription>{noteMessage}</AlertDescription>
          </Alert>

          <Button
            variant="outline"
            className="w-full"
            onClick={() => window.open(SUPPORT_WHATSAPP_URL, '_blank', 'noopener,noreferrer')}
          >
            <MessageCircleIcon className="size-4" aria-hidden="true" />
            Contact Support
          </Button>
        </div>

        {isOwner ? <FormBanner message={error} /> : null}

        <DialogFooter className="shrink-0 flex-col gap-3 border-t border-border pt-4 sm:flex-col [&>button]:flex-none">
          {isOwner && isTrialExpired ? (
            <p className="text-center text-xs text-muted-foreground">
              Zero hidden fees. GST included. No surprises.
            </p>
          ) : null}
          {isOwner ? (
            <Button
              className="w-full"
              loading={isOpening}
              onClick={() =>
                openPaymentPage({
                  site,
                  mode: 'renew',
                  returnTo: getCurrentReturnPath(),
                })
              }
            >
              {isTrialExpired ? 'Subscribe now' : 'Renew Subscription'}
            </Button>
          ) : null}
          <Button
            variant="outline"
            className="w-full"
            loading={logout.isPending}
            onClick={handleLogout}
          >
            <LogOutIcon className="size-4" aria-hidden="true" />
            Logout
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

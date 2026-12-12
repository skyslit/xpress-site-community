import { ClockIcon, InfoIcon, MessageCircleIcon } from 'lucide-react'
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
import { useSession } from '@/features/auth/hooks/useSession'
import { SUPPORT_WHATSAPP_URL } from '@/features/sites/lib/support'
import type { Site } from '../../api/sites.api'
import { useOpenPaymentPage } from '../../hooks/useOpenPaymentPage'
import { getCurrentReturnPath } from '../../lib/payment-redirect'

type RenewNowModalProps = {
  site: Site
  open: boolean
  onClose: () => void
}

export const RenewNowModal = ({ site, open, onClose }: RenewNowModalProps) => {
  const { session } = useSession()
  const { openPaymentPage, isOpening } = useOpenPaymentPage()

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Renew Now</DialogTitle>
          <DialogDescription>
            Subscription expired
            {session?.email ? ` for ${session.email}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex justify-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-warning/10">
              <ClockIcon className="size-8 text-warning" aria-hidden="true" />
            </div>
          </div>

          <Alert>
            <AlertDescription>Please renew to keep the site live.</AlertDescription>
          </Alert>

          <div className="space-y-2 rounded-lg border border-border p-4 text-sm">
            <p className="font-medium text-foreground">To keep your site live:</p>
            <ul className="list-inside list-disc space-y-1 text-muted-foreground">
              <li>Renew your subscription by selecting a plan</li>
              <li>Complete the payment process</li>
              <li>Your site will stay online without interruption</li>
            </ul>
          </div>

          <Alert>
            <InfoIcon aria-hidden="true" />
            <AlertDescription>
              All your data is safe. Renew now to avoid any disruption to your site.
            </AlertDescription>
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

        <DialogFooter className="flex-col gap-3 sm:flex-col [&>button]:flex-none">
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
            Renew Subscription
          </Button>
          <Button variant="outline" className="w-full" onClick={onClose}>
            I&apos;ll do it later
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { AlertCircleIcon, InfoIcon, MessageCircleIcon } from 'lucide-react'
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

type PaymentFailedModalProps = {
  site: Site
  open: boolean
  onClose: () => void
}

export const PaymentFailedModal = ({ site, open, onClose }: PaymentFailedModalProps) => {
  const { session } = useSession()
  const { openPaymentPage, isOpening } = useOpenPaymentPage()

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Auto Pay Failed</DialogTitle>
          <DialogDescription>
            We couldn&apos;t charge your saved payment method
            {session?.email ? ` (${session.email})` : ''}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex justify-center">
            <div className="flex size-16 items-center justify-center rounded-full bg-destructive/10">
              <AlertCircleIcon className="size-8 text-destructive" aria-hidden="true" />
            </div>
          </div>

          <Alert variant="destructive">
            <AlertDescription>
              Your auto pay renewal failed. Pay manually now to keep your site live.
            </AlertDescription>
          </Alert>

          <div className="space-y-2 rounded-lg border border-border p-4 text-sm">
            <p className="font-medium text-foreground">To keep your site live:</p>
            <ul className="list-inside list-disc space-y-1 text-muted-foreground">
              <li>Pay manually to renew your subscription</li>
              <li>Complete payment on the gateway page</li>
              <li>Your site will be restored immediately</li>
            </ul>
          </div>

          <Alert>
            <InfoIcon aria-hidden="true" />
            <AlertDescription>
              All your data is safe and will be restored once payment is completed.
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
            Pay manually now
          </Button>
          <Button variant="outline" className="w-full" onClick={onClose}>
            I&apos;ll do it later
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

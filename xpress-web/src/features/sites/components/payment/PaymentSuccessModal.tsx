import { ChevronRightIcon, SparklesIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type PaymentSuccessModalProps = {
  open: boolean
  onClose: () => void
}

export const PaymentSuccessModal = ({ open, onClose }: PaymentSuccessModalProps) => (
  <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Welcome to the premium lane!</DialogTitle>
        <DialogDescription>
          You&apos;ve upgraded how your business shows up online.
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col items-center py-4 text-center">
        <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-accent/10">
          <SparklesIcon className="size-7 text-accent" aria-hidden="true" />
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Thanks for subscribing to Xpress Site. Enjoy your premium benefits and extended usage
          limits.
        </p>
      </div>

      <DialogFooter>
        <Button className="w-full" size="lg" onClick={onClose}>
          Let&apos;s continue
          <ChevronRightIcon className="size-4" aria-hidden="true" />
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)

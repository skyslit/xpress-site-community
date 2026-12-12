import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type EcommerceInfoModalProps = {
  open: boolean
  onClose: () => void
}

export const EcommerceInfoModal = ({ open, onClose }: EcommerceInfoModalProps) => (
  <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
    <DialogContent className="max-w-md">
      <DialogHeader className="items-center text-center">
        <span className="rounded-full bg-[#1E6BE5] px-4 py-2.5 text-xs font-bold tracking-wide text-white uppercase">
          Just a head&apos;s up!
        </span>
        <DialogTitle className="mt-4 text-center text-2xl leading-8 font-normal">
          Xpress Site is an
          <br />
          <span className="font-semibold">Online Store/Ecommerce</span>
          <br />
          builder tool
        </DialogTitle>
        <DialogDescription className="sr-only">
          Xpress Site is dedicated to building online stores with checkout and order tools.
        </DialogDescription>
      </DialogHeader>

      <div className="space-y-3">
        <div className="rounded-xl bg-muted p-4">
          <p className="font-plex text-[0.9375rem] leading-5.5 text-foreground">
            Looking for a regular website? Xpress Site is dedicated exclusively to building online
            stores with checkout, payment gateways, and order management tools.
          </p>
        </div>
        <div className="rounded-xl bg-muted p-4">
          <p className="font-plex text-[0.9375rem] leading-5.5 text-foreground">
            If you just need a portfolio, blog, or informational business page without a shopping
            cart, other general website builders might be a better fit for you right now.
          </p>
        </div>
      </div>

      <DialogFooter>
        <Button className="w-full" size="lg" onClick={onClose}>
          Okay!
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)

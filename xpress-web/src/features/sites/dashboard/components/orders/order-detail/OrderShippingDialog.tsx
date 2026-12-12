import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

type OrderShippingDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  courier: string
  trackingId: string
  saving: boolean
  onCourierChange: (value: string) => void
  onTrackingIdChange: (value: string) => void
  onSave: () => void
}

export const OrderShippingDialog = ({
  open,
  onOpenChange,
  courier,
  trackingId,
  saving,
  onCourierChange,
  onTrackingIdChange,
  onSave,
}: OrderShippingDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Shipping details</DialogTitle>
        <DialogDescription>
          Add courier and tracking information for this order.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <Field>
          <FieldLabel>Courier</FieldLabel>
          <Input
            value={courier}
            onChange={(e) => onCourierChange(e.target.value)}
            placeholder="Courier name"
          />
        </Field>
        <Field>
          <FieldLabel>Tracking ID</FieldLabel>
          <Input
            value={trackingId}
            onChange={(e) => onTrackingIdChange(e.target.value)}
            placeholder="Tracking number"
          />
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="button" disabled={saving} onClick={onSave}>
          Save
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)

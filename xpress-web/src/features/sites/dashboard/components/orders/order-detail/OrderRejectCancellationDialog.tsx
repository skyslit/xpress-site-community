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
import { Textarea } from '@/components/ui/textarea'
import { CANCELLATION_REJECTION_REASONS } from '../../../lib/order-detail'

type OrderRejectCancellationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  isUpdating: boolean
  rejectionReasonId: string
  customRejectionReason: string
  onRejectionReasonIdChange: (id: string) => void
  onCustomRejectionReasonChange: (value: string) => void
  onConfirm: () => void
}

export const OrderRejectCancellationDialog = ({
  open,
  onOpenChange,
  isUpdating,
  rejectionReasonId,
  customRejectionReason,
  onRejectionReasonIdChange,
  onCustomRejectionReasonChange,
  onConfirm,
}: OrderRejectCancellationDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Reject cancellation request</DialogTitle>
        <DialogDescription>
          The customer will be notified that their cancellation request was declined.
        </DialogDescription>
      </DialogHeader>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {CANCELLATION_REJECTION_REASONS.map((reason) => (
            <Button
              key={reason.id}
              type="button"
              variant={rejectionReasonId === reason.id ? 'default' : 'outline'}
              size="sm"
              onClick={() => onRejectionReasonIdChange(reason.id)}
            >
              {reason.label}
            </Button>
          ))}
        </div>
        {rejectionReasonId === 'other' ? (
          <Field>
            <FieldLabel>Reason</FieldLabel>
            <Textarea
              value={customRejectionReason}
              onChange={(e) => onCustomRejectionReasonChange(e.target.value)}
              placeholder="Explain why the cancellation was rejected"
            />
          </Field>
        ) : null}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
        <Button type="button" disabled={isUpdating} onClick={onConfirm}>
          Reject request
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)

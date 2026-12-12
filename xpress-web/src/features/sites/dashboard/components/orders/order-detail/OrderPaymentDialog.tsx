import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { PAYMENT_STATUS_OPTIONS } from '../../../lib/order-detail'

type OrderPaymentDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: StoreOrder
  isUpdating: boolean
  onSelectPaymentStatus: (status: string, label: string) => void
}

export const OrderPaymentDialog = ({
  open,
  onOpenChange,
  order,
  isUpdating,
  onSelectPaymentStatus,
}: OrderPaymentDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Update payment status</DialogTitle>
        <DialogDescription>Choose a new payment status for this order.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2">
        {PAYMENT_STATUS_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            variant={order.paymentStatus === option.value ? 'default' : 'outline'}
            size="sm"
            disabled={isUpdating}
            onClick={() => {
              if (option.value === order.paymentStatus) return
              onSelectPaymentStatus(option.value, option.label)
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </DialogContent>
  </Dialog>
)

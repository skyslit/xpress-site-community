import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { ORDER_STATUS_OPTIONS } from '../../../lib/order-detail'

type OrderStatusDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  order: StoreOrder
  isUpdating: boolean
  onSelectStatus: (status: string, label: string) => void
}

export const OrderStatusDialog = ({
  open,
  onOpenChange,
  order,
  isUpdating,
  onSelectStatus,
}: OrderStatusDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Update order status</DialogTitle>
        <DialogDescription>Choose a new status for this order.</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-2">
        {ORDER_STATUS_OPTIONS.map((option) => (
          <Button
            key={option.value}
            type="button"
            variant={order.status === option.value ? 'default' : 'outline'}
            size="sm"
            disabled={isUpdating}
            onClick={() => {
              if (option.value === order.status) return
              onSelectStatus(option.value, option.label)
            }}
          >
            {option.label}
          </Button>
        ))}
      </div>
    </DialogContent>
  </Dialog>
)

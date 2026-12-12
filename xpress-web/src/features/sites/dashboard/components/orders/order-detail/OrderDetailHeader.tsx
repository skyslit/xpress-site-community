import { CircleXIcon, IndianRupeeIcon, MoreVerticalIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { AppBreadcrumbs } from '@/components/common/Breadcrumbs'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { OrderStatus } from '@/features/sites/components/OrderStatus'
import { PaymentStatusBadge } from '@/features/sites/components/PaymentStatusBadge'
import packageIcon from '@/assets/icons/package.svg'
import { cn } from '@/lib/utils'
import { hasCancellationRequested } from '../../../lib/order-detail'
import { formatOrderDate } from '../../../lib/store-dashboard.utils'
import { CopyFieldButton } from './CopyFieldButton'

type OrderDetailHeaderProps = {
  order: StoreOrder
  isUpdating: boolean
  ordersHref: string
  onEditPaymentStatus: () => void
  onEditOrderStatus: () => void
  onCancelOrder: () => void
  onDeleteClick: () => void
  className?: string
}

export const OrderDetailHeader = ({
  order,
  isUpdating,
  ordersHref,
  onEditPaymentStatus,
  onEditOrderStatus,
  onCancelOrder,
  onDeleteClick,
  className,
}: OrderDetailHeaderProps) => {
  const status = order.status.toLowerCase()
  const showCancelOrder =
    !hasCancellationRequested(order) &&
    status !== 'cancelled' &&
    status !== 'delivered' &&
    status !== 'refunded'

  return (
    <div className={cn('space-y-7', className)}>
      <AppBreadcrumbs
        items={[
          { label: 'All Orders', href: ordersHref },
          { label: order.orderNumber },
        ]}
      />

      <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <div className="flex size-[55px] shrink-0 items-center justify-center rounded-xl bg-[#F7F7F7] dark:bg-muted/40">
          <img src={packageIcon} alt="" className="h-7 w-auto" aria-hidden="true" />
        </div>
        <div className="min-w-0 space-y-2">
          <div className="flex items-center gap-2">
            <h2 className="font-bricolage text-xl font-semibold text-foreground max-lg:font-inter max-lg:text-lg max-lg:font-bold">
              {order.orderNumber}
            </h2>
            <CopyFieldButton
              value={order.orderNumber}
              label="order number"
              className="size-6 shrink-0 max-lg:rounded-md max-lg:border max-lg:border-[#E2E2E2]"
              iconClassName="size-3.5"
            />
          </div>
          <p className="hidden text-xs text-muted-foreground lg:block">
            Placed {formatOrderDate(order.orderDate)}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatus
              status={order.status}
              variant="pill"
              className="h-5 min-h-5 px-2 py-0.5 text-xs font-medium"
            />
            <PaymentStatusBadge
              status={order.paymentStatus ?? 'pending'}
              className="max-lg:hidden"
            />
          </div>
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="More options"
            disabled={isUpdating}
          >
            <MoreVerticalIcon className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuItem disabled={isUpdating} onClick={onEditPaymentStatus}>
            <IndianRupeeIcon className="size-4" aria-hidden="true" />
            Edit Payment Status
          </DropdownMenuItem>
          <DropdownMenuItem disabled={isUpdating} onClick={onEditOrderStatus}>
            <PencilIcon className="size-4" aria-hidden="true" />
            Edit Order Status
          </DropdownMenuItem>
          {showCancelOrder ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                disabled={isUpdating}
                onClick={onCancelOrder}
              >
                <CircleXIcon className="size-4" aria-hidden="true" />
                Cancel order
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuSeparator />
          )}
          <DropdownMenuItem
            variant="destructive"
            disabled={isUpdating}
            onClick={onDeleteClick}
          >
            <Trash2Icon className="size-4" aria-hidden="true" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      </div>
    </div>
  )
}

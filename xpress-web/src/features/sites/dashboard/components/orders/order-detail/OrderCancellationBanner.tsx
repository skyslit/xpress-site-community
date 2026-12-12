import { CircleXIcon, ClockIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { cn } from '@/lib/utils'
import { hasCancellationRequested } from '../../../lib/order-detail'
import { formatOrderDate } from '../../../lib/store-dashboard.utils'

type OrderCancellationBannerProps = {
  order: StoreOrder
  isUpdating: boolean
  onRejectRequest: () => void
  className?: string
}

export const OrderCancellationBanner = ({
  order,
  isUpdating,
  onRejectRequest,
  className,
}: OrderCancellationBannerProps) => {
  const requested = hasCancellationRequested(order)
  const cancelledWithReason = order.status.toLowerCase() === 'cancelled' && Boolean(order.cancellationReason)

  if (!requested && !cancelledWithReason) return null

  return (
    <div
      className={cn(
        'rounded-[13px] border p-4',
        requested
          ? 'border-[#FDE68A] bg-[#FFFBEB]'
          : 'border-[#FECACA] bg-[#FEF2F2]',
        className,
      )}
    >
      <div className="mb-3 flex items-start gap-3">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full',
            requested ? 'bg-[#FEF3C7]' : 'bg-[#FEE2E2]',
          )}
        >
          {requested ? (
            <ClockIcon className="size-5 text-[#B45309]" aria-hidden="true" />
          ) : (
            <CircleXIcon className="size-5 text-[#B83634]" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p
            className={cn(
              'font-bricolage text-base font-semibold',
              requested ? 'text-[#B45309]' : 'text-[#B83634]',
            )}
          >
            {requested ? 'Cancellation requested' : 'Cancellation details'}
          </p>
          <p
            className={cn(
              'mt-1 font-inter text-sm',
              requested ? 'text-[#92400E]' : 'text-[#991B1B]',
            )}
          >
            {requested
              ? 'The customer has asked to cancel this order. Review the reason below and confirm cancellation if you agree.'
              : 'This order was cancelled with the following reason.'}
          </p>
        </div>
      </div>
      {order.cancellationReason ? (
        <div className="mb-2">
          <p className="font-inter text-xs text-muted-foreground">Reason</p>
          <p className="font-inter text-sm text-foreground">{order.cancellationReason}</p>
        </div>
      ) : null}
      {requested && order.cancellationRequestedAt ? (
        <div className="mb-2">
          <p className="font-inter text-xs text-muted-foreground">Requested on</p>
          <p className="font-inter text-sm text-foreground">
            {formatOrderDate(order.cancellationRequestedAt)}
          </p>
        </div>
      ) : null}
      {!requested && order.cancelledAt ? (
        <div className="mb-2">
          <p className="font-inter text-xs text-muted-foreground">Cancelled on</p>
          <p className="font-inter text-sm text-foreground">{formatOrderDate(order.cancelledAt)}</p>
        </div>
      ) : null}
      {requested ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 h-auto w-full rounded-xl border-[#F59E0B] py-2.5 font-inter text-sm font-medium text-[#92400E] hover:bg-[#FEF3C7] hover:text-[#92400E]"
          disabled={isUpdating}
          onClick={onRejectRequest}
        >
          <CircleXIcon className="size-4" aria-hidden="true" />
          Decline cancellation request
        </Button>
      ) : null}
    </div>
  )
}

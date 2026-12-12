import {
  ChevronDownIcon,
  ChevronRightIcon,
  CircleXIcon,
  FileTextIcon,
  PrinterIcon,
  TruckIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { cn } from '@/lib/utils'
import {
  canDownloadShippingLabel,
  hasCancellationRequested,
  SHIPPING_LABEL_PAPER_SIZES,
  type ShippingLabelPaperSize,
} from '../../../lib/order-detail'

const mobilePaymentButtonClass =
  'max-lg:h-auto max-lg:flex-1 max-lg:rounded-xl max-lg:border-[#D9D9D9] max-lg:bg-white max-lg:py-[13px] max-lg:font-inter max-lg:text-sm max-lg:font-medium max-lg:text-black max-lg:hover:bg-white max-lg:hover:text-black'

const mobilePrimaryButtonClass =
  'max-lg:h-auto max-lg:flex-1 max-lg:rounded-xl max-lg:bg-black max-lg:py-[13px] max-lg:font-inter max-lg:text-sm max-lg:font-medium max-lg:text-white max-lg:hover:bg-black/90 max-lg:hover:text-white'

type OrderActionBarProps = {
  order: StoreOrder
  isUpdating: boolean
  showSchedulePickup: boolean
  onConfirmPaymentPaid: () => void
  onEditPaymentStatus: () => void
  onConfirmOrder: () => void
  onSchedulePickup: () => void
  onMarkShipped: () => void
  onMarkDelivered: () => void
  onEditOrderStatus: () => void
  onCancelOrder: () => void
  onPrintInvoice: () => void
  onPrintShippingLabel: (paperSize: ShippingLabelPaperSize) => void
  className?: string
}

export const OrderActionBar = ({
  order,
  isUpdating,
  showSchedulePickup,
  onConfirmPaymentPaid,
  onEditPaymentStatus,
  onConfirmOrder,
  onSchedulePickup,
  onMarkShipped,
  onMarkDelivered,
  onEditOrderStatus,
  onCancelOrder,
  onPrintInvoice,
  onPrintShippingLabel,
  className,
}: OrderActionBarProps) => {
  const cancellationRequested = hasCancellationRequested(order)
  const status = order.status.toLowerCase()
  const showPrintInvoice = Boolean(order.invoiceGenerated)
  const showShippingLabel = canDownloadShippingLabel(order)
  const showPrintMenu = showPrintInvoice || showShippingLabel
  const showCancelOrder =
    !cancellationRequested &&
    status !== 'cancelled' &&
    status !== 'delivered' &&
    status !== 'refunded'

  return (
    <div
      className={cn(
        'flex flex-wrap gap-2 max-lg:flex-nowrap max-lg:items-stretch max-lg:gap-2.5 max-lg:border-y max-lg:border-dashed max-lg:border-[#C1C1C1] max-lg:py-6',
        className,
      )}
    >
      {order.paymentStatus === 'pending' ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={mobilePaymentButtonClass}
          disabled={isUpdating}
          onClick={onConfirmPaymentPaid}
        >
          Mark as paid
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={mobilePaymentButtonClass}
          disabled={isUpdating}
          onClick={onEditPaymentStatus}
        >
          Edit payment status
        </Button>
      )}

      {cancellationRequested ? (
        <Button
          type="button"
          size="sm"
          className={cn(
            'hidden max-lg:inline-flex',
            mobilePrimaryButtonClass,
            'max-lg:bg-[#B83634] max-lg:hover:bg-[#B83634]/90',
          )}
          disabled={isUpdating}
          onClick={onCancelOrder}
        >
          <CircleXIcon className="size-4" aria-hidden="true" />
          Cancel order
        </Button>
      ) : null}

      {status === 'placed' ? (
        <Button
          type="button"
          size="sm"
          className={cn(mobilePrimaryButtonClass, cancellationRequested && 'max-lg:hidden')}
          disabled={isUpdating}
          onClick={onConfirmOrder}
        >
          Confirm order
          <ChevronRightIcon className="hidden size-4 max-lg:block" aria-hidden="true" />
        </Button>
      ) : null}
      {showSchedulePickup ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="max-lg:hidden"
          onClick={onSchedulePickup}
        >
          <TruckIcon className="size-4" aria-hidden="true" />
          Schedule pickup
        </Button>
      ) : null}
      {status === 'confirmed' ? (
        <Button
          type="button"
          size="sm"
          className={cn(mobilePrimaryButtonClass, cancellationRequested && 'max-lg:hidden')}
          disabled={isUpdating}
          onClick={onMarkShipped}
        >
          Mark as shipped
          <ChevronRightIcon className="hidden size-4 max-lg:block" aria-hidden="true" />
        </Button>
      ) : null}
      {status === 'shipped' ? (
        <Button
          type="button"
          size="sm"
          className={cn(mobilePrimaryButtonClass, cancellationRequested && 'max-lg:hidden')}
          disabled={isUpdating}
          onClick={onMarkDelivered}
        >
          Mark as delivered
          <ChevronRightIcon className="hidden size-4 max-lg:block" aria-hidden="true" />
        </Button>
      ) : null}
      {status === 'delivered' || status === 'cancelled' || status === 'refunded' ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className={cn(mobilePrimaryButtonClass, cancellationRequested && 'max-lg:hidden')}
          disabled={isUpdating}
          onClick={onEditOrderStatus}
        >
          Edit order status
        </Button>
      ) : null}

      {showPrintMenu || showCancelOrder ? (
        <span
          className="mx-1 h-8 w-px shrink-0 self-center bg-border max-lg:hidden"
          aria-hidden="true"
        />
      ) : null}

      {showPrintMenu ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-lg:hidden"
              disabled={isUpdating}
            >
              <PrinterIcon className="size-4" aria-hidden="true" />
              Print
              <ChevronDownIcon className="size-4" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-56">
            {showPrintInvoice ? (
              <DropdownMenuItem disabled={isUpdating} onClick={onPrintInvoice}>
                <PrinterIcon className="size-4" aria-hidden="true" />
                Print Invoice
              </DropdownMenuItem>
            ) : null}
            {showShippingLabel ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <PrinterIcon className="size-4" aria-hidden="true" />
                  Print Shipping Label
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {SHIPPING_LABEL_PAPER_SIZES.map((size) => (
                    <DropdownMenuItem key={size} onClick={() => onPrintShippingLabel(size)}>
                      {size}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      {showCancelOrder ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive max-lg:hidden"
          disabled={isUpdating}
          onClick={onCancelOrder}
        >
          <CircleXIcon className="size-4" aria-hidden="true" />
          Cancel order
        </Button>
      ) : null}
    </div>
  )
}

type OrderDetailMobileFooterProps = {
  order: StoreOrder
  isUpdating: boolean
  onPrintInvoice: () => void
  onCancelOrder: () => void
  className?: string
}

export const OrderDetailMobileFooter = ({
  order,
  isUpdating,
  onPrintInvoice,
  onCancelOrder,
  className,
}: OrderDetailMobileFooterProps) => {
  const cancellationRequested = hasCancellationRequested(order)
  const status = order.status.toLowerCase()
  const showPrintInvoice = Boolean(order.invoiceGenerated)
  const showCancelOrder =
    !cancellationRequested && status !== 'cancelled' && status !== 'delivered' && status !== 'refunded'

  if (!showPrintInvoice && !showCancelOrder) return null

  return (
    <div
      className={cn(
        'hidden flex-col gap-3 border-t border-dashed border-[#C1C1C1] pt-6 max-lg:flex',
        className,
      )}
    >
      {showPrintInvoice ? (
        <Button
          type="button"
          variant="outline"
          className="h-auto w-full rounded-xl border-[#D9D9D9] py-3 font-inter text-sm font-medium"
          disabled={isUpdating}
          onClick={onPrintInvoice}
        >
          <FileTextIcon className="size-4" aria-hidden="true" />
          Download Invoice (PDF)
        </Button>
      ) : null}
      {showCancelOrder ? (
        <Button
          type="button"
          variant="outline"
          className="h-auto w-full rounded-xl border-transparent py-3 font-inter text-sm font-medium text-[#B83634] hover:bg-[#B83634]/10 hover:text-[#B83634]"
          disabled={isUpdating}
          onClick={onCancelOrder}
        >
          <CircleXIcon className="size-4" aria-hidden="true" />
          Cancel order
        </Button>
      ) : null}
    </div>
  )
}

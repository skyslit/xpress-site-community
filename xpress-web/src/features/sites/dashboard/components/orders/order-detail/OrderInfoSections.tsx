import { ChevronDownIcon, PencilIcon, PlusCircleIcon, PrinterIcon, SparklesIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { PaymentStatusBadge } from '@/features/sites/components/PaymentStatusBadge'
import { cn } from '@/lib/utils'
import {
  formatOrderAddress,
  formatOrderCouponDetail,
  formatPrepaymentMethodLabel,
  getOrderCoupons,
  canDownloadShippingLabel,
  isDigitalOnlyOrder,
  isShiprocketShipment,
  SHIPPING_LABEL_PAPER_SIZES,
  type ShippingLabelPaperSize,
} from '../../../lib/order-detail'
import { formatCurrency, formatOrderDate } from '../../../lib/store-dashboard.utils'
import { CopyFieldButton } from './CopyFieldButton'
import { OrderShiprocketSection } from './OrderShiprocketSection'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type SectionClassName = {
  className?: string
}

type OrderCustomerSectionProps = {
  order: StoreOrder
} & SectionClassName

type OrderPaymentSectionProps = {
  order: StoreOrder
} & SectionClassName

type OrderCustomerNoteSectionProps = {
  order: StoreOrder
} & SectionClassName

type OrderDeliveryAddressSectionProps = {
  order: StoreOrder
  isUpdating: boolean
  onPrintShippingLabel: (paperSize: ShippingLabelPaperSize) => void
} & SectionClassName

type OrderShippingDetailsSectionProps = {
  order: StoreOrder
  onEditShipping: () => void
  showSchedulePickup: boolean
  onSchedulePickup: () => void
  providerLabel?: string
  providerLogoUrl?: string
} & SectionClassName

export const OrderCustomerSection = ({ order, className }: OrderCustomerSectionProps) => (
  <section
    className={cn(
      'space-y-3 rounded-[13px] bg-[#F9F9F9] p-4 dark:bg-muted/40 max-lg:bg-[#F7F7F7]',
      className,
    )}
  >
    <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
      Customer Details
    </h3>
    <dl className="space-y-2 text-sm max-lg:space-y-3">
      <div className="flex items-start justify-between gap-4 max-lg:items-center">
        <dt className="shrink-0 pt-px text-muted-foreground max-lg:pt-0">Receiver's Name:</dt>
        <dd className="flex items-start justify-end gap-1 text-right text-foreground max-lg:items-center">
          <span className="leading-5">{order.deliveryAddress?.name ?? '—'}</span>
          {order.deliveryAddress?.name ? (
            <CopyFieldButton value={order.deliveryAddress.name} label="receiver name" />
          ) : null}
        </dd>
      </div>
      <div className="flex items-start justify-between gap-4 max-lg:items-center">
        <dt className="shrink-0 pt-px text-muted-foreground max-lg:pt-0">Contact No:</dt>
        <dd className="flex items-start justify-end gap-1 text-right text-foreground max-lg:items-center">
          <span className="leading-5">{order.deliveryAddress?.phone ?? '—'}</span>
          {order.deliveryAddress?.phone ? (
            <CopyFieldButton value={order.deliveryAddress.phone} label="contact number" />
          ) : null}
        </dd>
      </div>
      {order.deliveryAddress?.secondaryPhone ? (
        <div className="flex items-start justify-between gap-4 max-lg:items-center">
          <dt className="shrink-0 pt-px text-muted-foreground max-lg:pt-0">Alternate No:</dt>
          <dd className="flex items-start justify-end gap-1 text-right text-foreground max-lg:items-center">
            <span className="leading-5">{order.deliveryAddress.secondaryPhone}</span>
            <CopyFieldButton value={order.deliveryAddress.secondaryPhone} label="alternate number" />
          </dd>
        </div>
      ) : null}
      <div className="flex items-start justify-between gap-4 max-lg:items-center">
        <dt className="shrink-0 pt-px text-muted-foreground max-lg:pt-0">Email:</dt>
        <dd className="flex items-start justify-end gap-1 text-right text-foreground max-lg:items-center">
          <span className="leading-5">{order.customerInfo?.email ?? '—'}</span>
          {order.customerInfo?.email ? (
            <CopyFieldButton value={order.customerInfo.email} label="email" />
          ) : null}
        </dd>
      </div>
    </dl>
  </section>
)

export const OrderPaymentSection = ({ order, className }: OrderPaymentSectionProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const amountPaid = Number(order.pricing?.amountDueNow ?? 0)
  const dueOnDelivery = Number(order.pricing?.payOnDeliveryAmount ?? 0)
  const showAmountPaid = amountPaid > 0 && dueOnDelivery > 0
  const showDueOnDelivery = dueOnDelivery > 0
  const prepaymentLabel = formatPrepaymentMethodLabel(order.paymentMethod?.prepaymentMethod)
  const coupons = getOrderCoupons(order)

  return (
    <section
      className={cn(
        'space-y-3 rounded-lg border border-border p-4 max-lg:rounded-[13px] max-lg:border-0 max-lg:bg-[#F7F7F7] dark:max-lg:bg-muted/40',
        className,
      )}
    >
      <h3 className="text-sm font-medium text-foreground max-lg:hidden">Payment</h3>
      <dl className="space-y-2 text-sm max-lg:space-y-3">
        <div className="hidden justify-between gap-4 max-lg:flex">
          <dt className="text-[#747474]">Order placed on:</dt>
          <dd className="text-right text-foreground">{formatOrderDate(order.orderDate)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground max-lg:text-[#747474]">
            <span className="max-lg:hidden">Method</span>
            <span className="hidden max-lg:inline">Payment Method:</span>
          </dt>
          <dd className="text-right text-foreground">
            {order.paymentMethod?.name ?? order.paymentMethod?.type ?? '—'}
          </dd>
        </div>
        {order.deliveryMeta?.deliveryOptionTitle ? (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground max-lg:text-[#747474]">
              <span className="max-lg:hidden">Shipping option</span>
              <span className="hidden max-lg:inline">Delivery option:</span>
            </dt>
            <dd className="text-right text-foreground">{order.deliveryMeta.deliveryOptionTitle}</dd>
          </div>
        ) : null}
        {prepaymentLabel ? (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground max-lg:text-[#747474]">Prepayment method:</dt>
            <dd className="text-right text-foreground">{prepaymentLabel}</dd>
          </div>
        ) : null}
        {order.paymentMethod?.transactionId ? (
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground max-lg:text-[#747474]">
              <span className="max-lg:hidden">Transaction ID</span>
              <span className="hidden max-lg:inline">Transaction ID:</span>
            </dt>
            <dd className="text-right text-foreground">{order.paymentMethod.transactionId}</dd>
          </div>
        ) : null}
        {order.deliveryMeta?.expectedDeliveryDate ? (
          <div className="hidden justify-between gap-4 max-lg:flex">
            <dt className="text-[#747474]">Expected delivery:</dt>
            <dd className="text-right text-foreground">
              {formatOrderDate(order.deliveryMeta.expectedDeliveryDate)}
            </dd>
          </div>
        ) : null}
        {coupons.length > 0 ? (
          <div className="hidden justify-between gap-4 max-lg:flex">
            <dt className="text-[#747474]">Coupon{coupons.length > 1 ? 's' : ''}:</dt>
            <dd className="text-right text-foreground">
              {coupons
                .map((coupon) => {
                  const detail = formatOrderCouponDetail(coupon, currencySymbol)
                  return detail ? `${coupon.code} (${detail})` : coupon.code
                })
                .join(', ')}
            </dd>
          </div>
        ) : null}
        <div className="hidden items-center justify-between gap-4 max-lg:flex">
          <dt className="text-[#747474]">Payment Status:</dt>
          <dd>
            <PaymentStatusBadge
              status={order.paymentStatus ?? 'pending'}
              className="rounded-xl border-[#C1C1C1] bg-white px-2.5 py-1 font-inter text-xs font-medium text-[#747474]"
            />
          </dd>
        </div>
        {showAmountPaid ? (
          <div className="flex justify-between gap-4 max-lg:hidden">
            <dt className="text-muted-foreground">Amount paid</dt>
            <dd className="font-inter text-right text-sm font-normal tabular-nums text-foreground">
              {currencySymbol}{formatCurrency(amountPaid)}
            </dd>
          </div>
        ) : null}
        {showDueOnDelivery ? (
          <div className="flex justify-between gap-4 max-lg:hidden">
            <dt className="text-muted-foreground">Due on delivery</dt>
            <dd className="font-inter text-right text-sm font-semibold tabular-nums text-foreground">
              {currencySymbol}{formatCurrency(dueOnDelivery)}
            </dd>
          </div>
        ) : null}
      </dl>
    </section>
  )
}

export const OrderCustomerNoteSection = ({ order, className }: OrderCustomerNoteSectionProps) => {
  const note = order.customerNote?.trim()
  if (!note) return null

  return (
    <section
      className={cn(
        'space-y-2 rounded-lg border border-border p-4 max-lg:rounded-[13px] max-lg:border-0 max-lg:bg-[#F7F7F7] dark:max-lg:bg-muted/40',
        className,
      )}
    >
      <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
        <span className="max-lg:hidden">Customer note</span>
        <span className="hidden max-lg:inline">Order Instructions</span>
      </h3>
      <p className="text-sm text-muted-foreground max-lg:italic max-lg:leading-5 max-lg:text-foreground">
        <span className="max-lg:hidden">{note}</span>
        <span className="hidden max-lg:inline">"{note}"</span>
      </p>
    </section>
  )
}

export const OrderDeliveryAddressSection = ({
  order,
  isUpdating,
  onPrintShippingLabel,
  className,
}: OrderDeliveryAddressSectionProps) => {
  const formattedAddress = formatOrderAddress(order)
  const showShippingLabel = canDownloadShippingLabel(order)

  return (
    <section
      className={cn(
        'space-y-3 rounded-[13px] bg-[#F9F9F9] p-4 dark:bg-muted/40 max-lg:bg-[#F7F7F7]',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
          Delivery Address
        </h3>
        <div className="flex items-center gap-1">
          {formattedAddress !== '—' ? (
            <CopyFieldButton value={formattedAddress} label="address" />
          ) : null}
          {showShippingLabel ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="hidden h-auto gap-1 px-2 py-1 font-inter text-xs font-medium max-lg:inline-flex"
                  disabled={isUpdating}
                >
                  <PrinterIcon className="size-3.5" aria-hidden="true" />
                  Print shipping label
                  <ChevronDownIcon className="size-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-28">
                {SHIPPING_LABEL_PAPER_SIZES.map((size) => (
                  <DropdownMenuItem key={size} onClick={() => onPrintShippingLabel(size)}>
                    {size}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
        </div>
      </div>
      <p className="text-sm leading-5 wrap-break-word text-foreground">{formattedAddress}</p>
      {order.deliveryMeta?.expectedDeliveryDate ? (
        <dl className="space-y-2 text-sm max-lg:hidden">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Expected</dt>
            <dd className="text-right text-foreground">
              {formatOrderDate(order.deliveryMeta.expectedDeliveryDate)}
            </dd>
          </div>
        </dl>
      ) : null}
    </section>
  )
}

const ShippingField = ({
  label,
  value,
  onEdit,
}: {
  label: string
  value?: string | null
  onEdit: () => void
}) => {
  const trimmed = value?.trim()
  return (
    <div className="mt-2.5">
      <p className="font-inter text-[13px] font-medium text-[#6B7280]">{label}:</p>
      {trimmed ? (
        <div className="mt-1 flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="font-inter text-[13px] font-medium text-foreground">{trimmed}</span>
            <button
              type="button"
              className="cursor-pointer p-0.5"
              aria-label={`Edit ${label.toLowerCase()}`}
              onClick={onEdit}
            >
              <PencilIcon className="size-3 text-muted-foreground" aria-hidden="true" />
            </button>
          </div>
          <CopyFieldButton
            value={trimmed}
            label={label.toLowerCase()}
            className="size-4 shrink-0 max-lg:size-7 max-lg:rounded-lg max-lg:border max-lg:border-[#E5E7EB] max-lg:bg-white"
            iconClassName="size-3 max-lg:size-3.5"
          />
        </div>
      ) : (
        <button
          type="button"
          className="mt-1.5 flex cursor-pointer items-center gap-1.5 py-1.5 font-inter text-[13px] font-medium text-[#2563EB]"
          onClick={onEdit}
        >
          <PlusCircleIcon className="size-4" aria-hidden="true" />
          Add {label}
        </button>
      )}
    </div>
  )
}

export const OrderShippingDetailsSection = ({
  order,
  onEditShipping,
  showSchedulePickup,
  onSchedulePickup,
  providerLabel,
  providerLogoUrl,
  className,
}: OrderShippingDetailsSectionProps) => {
  const shiprocketScheduled = isShiprocketShipment(order)
  const digitalOnly = isDigitalOnlyOrder(order)
  const status = order.status.toLowerCase()
  const hideOnMobile = status === 'placed' || digitalOnly

  return (
    <section
      className={cn(
        'space-y-3 rounded-[13px] bg-[#F9F9F9] p-4 dark:bg-muted/40 max-lg:border max-lg:border-[#E5E7EB] max-lg:bg-white xl:rounded-lg xl:border xl:border-border xl:bg-transparent dark:xl:bg-transparent',
        hideOnMobile && 'max-lg:hidden',
        className,
      )}
    >
      <div>
        <h3 className="text-sm font-medium text-foreground max-lg:font-bricolage max-lg:text-base max-lg:font-semibold">
          Shipping Details
        </h3>
        <p className="mt-1 font-inter text-xs text-[#6B7280]">
          Update shipping details for this order. This information will be shown to the customer.
        </p>
      </div>

      <ShippingField
        label="Courier"
        value={order.shippingSettings?.courier}
        onEdit={onEditShipping}
      />
      <ShippingField
        label="Tracking ID"
        value={order.shippingSettings?.trackingId}
        onEdit={onEditShipping}
      />

      {shiprocketScheduled ? (
        <div className="hidden max-lg:block">
          <OrderShiprocketSection order={order} providerLabel={providerLabel} />
        </div>
      ) : showSchedulePickup ? (
        <button
          type="button"
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-linear-to-br from-[#8B5CF6] via-[#6366F1] to-[#2563EB] px-2 py-2.5 transition-[filter] duration-150 hover:brightness-110 active:brightness-95 max-lg:mt-4 max-lg:py-3"
          onClick={onSchedulePickup}
        >
          <SparklesIcon className="size-3.5 shrink-0 text-white max-lg:size-4 lg:size-4" aria-hidden="true" />
          <span className="flex items-center gap-1 whitespace-nowrap">
            <span className="font-inter text-[11px] font-medium text-white max-lg:text-sm lg:text-sm">
              Schedule pickup{providerLabel ? ` via ${providerLabel}` : ''}
            </span>
            {providerLogoUrl ? (
              <span className="shrink-0 rounded-md bg-white px-1 py-0.5">
                <img src={providerLogoUrl} alt="" className="h-3 w-auto" />
              </span>
            ) : null}
          </span>
        </button>
      ) : null}
    </section>
  )
}

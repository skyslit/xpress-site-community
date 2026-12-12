import { useEffect, useRef, useState } from 'react'
import { InfoIcon, XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { cn } from '@/lib/utils'
import {
  formatOrderCouponDetail,
  getOrderCoupons,
  getOrderPaymentFee,
} from '../../../lib/order-detail'
import { getOrderTotal } from '../../../lib/orders-list'
import { formatCurrency } from '../../../lib/store-dashboard.utils'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type OrderTotalsSectionProps = {
  order: StoreOrder
  className?: string
}

export const OrderTotalsSection = ({ order, className }: OrderTotalsSectionProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const orderCoupons = getOrderCoupons(order)
  const paymentFee = getOrderPaymentFee(order)
  const amountPaid = Number(order.pricing?.amountDueNow ?? 0)
  const dueOnDelivery = Number(order.pricing?.payOnDeliveryAmount ?? 0)
  const showAmountPaid = amountPaid > 0 && dueOnDelivery > 0
  const showDueOnDelivery = dueOnDelivery > 0
  const handlingFee = Number(order.pricing?.handlingFee)
  const handlingFeeNotes = order.pricing?.handlingFeeNotes ?? []
  const [handlingFeeExpanded, setHandlingFeeExpanded] = useState(false)
  const handlingFeeRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!handlingFeeExpanded) return

    const onPointerDown = (event: PointerEvent) => {
      if (handlingFeeRef.current?.contains(event.target as Node)) return
      setHandlingFeeExpanded(false)
    }

    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [handlingFeeExpanded])

  return (
    <section
      className={cn(
        'space-y-2 rounded-lg border border-border p-4 pb-2 text-sm max-lg:rounded-none max-lg:border-0 max-lg:px-0 max-lg:py-4',
        className,
      )}
    >
      {orderCoupons.length > 0 ? (
        <div className="mb-3 hidden border-b border-[#E5E7EB] pb-3 max-lg:block">
          <p className="mb-2 font-inter text-[11px] uppercase text-[#6B7280]">
            Coupon{orderCoupons.length > 1 ? 's' : ''} applied
          </p>
          {orderCoupons.map((coupon) => {
            const detail = formatOrderCouponDetail(coupon, currencySymbol)
            return (
              <div key={coupon.code} className="flex justify-between gap-4">
                <span className="text-[#747474]">Code:</span>
                <span className="text-right font-inter font-semibold text-foreground">
                  {coupon.code}
                  {detail ? <span className="font-normal text-[#6B7280]"> ({detail})</span> : null}
                </span>
              </div>
            )
          })}
        </div>
      ) : null}
      <div className="flex justify-between gap-4">
        <span className="text-muted-foreground max-lg:text-[#747474]">
          Subtotal<span className="hidden max-lg:inline">:</span>
        </span>
        <span className="font-inter text-sm font-normal tabular-nums text-foreground">
          {currencySymbol}{formatCurrency(order.pricing?.subtotal ?? 0)}
        </span>
      </div>
      {(order.pricing?.shipping ?? order.pricing?.deliveryFee) ? (
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground max-lg:text-[#747474]">
            <span className="max-lg:hidden">Delivery</span>
            <span className="hidden max-lg:inline">Shipping:</span>
          </span>
          <span className="font-inter text-sm font-normal tabular-nums text-foreground">
            {currencySymbol}{formatCurrency(order.pricing?.shipping ?? order.pricing?.deliveryFee ?? 0)}
          </span>
        </div>
      ) : null}
      {handlingFee > 0 ? (
        <div ref={handlingFeeRef} className="space-y-2">
          <div className="flex justify-between gap-4">
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="-ml-2 h-7 gap-1 px-2 text-muted-foreground max-lg:text-[#747474] hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent"
              aria-label="Handling fee breakdown"
              aria-expanded={handlingFeeExpanded}
              onClick={() => setHandlingFeeExpanded((open) => !open)}
            >
              Handling Fee<span className="hidden max-lg:inline">:</span>
              <InfoIcon className="size-3.5" />
            </Button>
            <span className="font-inter text-sm font-normal tabular-nums text-foreground">
              {currencySymbol}{formatCurrency(handlingFee)}
            </span>
          </div>
          {handlingFeeExpanded ? (
            <div className="overflow-hidden rounded-lg border border-[#E5E7EB] bg-[#FAFAFA]">
              <div className="flex items-center justify-between gap-2 border-b border-[#E5E7EB] bg-white px-3.5 py-2.5">
                <p className="m-0 font-inter text-[13px] font-semibold text-foreground">
                  Handling fee breakdown
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  className="size-5 text-[#6B7280] hover:bg-transparent hover:text-foreground"
                  aria-label="Close handling fee breakdown"
                  onClick={() => setHandlingFeeExpanded(false)}
                >
                  <XIcon className="size-3.5" />
                </Button>
              </div>
              <div className="flex justify-between gap-3 border-b border-[#E5E7EB] bg-[#F3F4F6] px-3.5 py-2">
                <span className="font-inter text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
                  Product
                </span>
                <span className="shrink-0 font-inter text-[11px] font-medium uppercase tracking-wide text-[#6B7280]">
                  Amount
                </span>
              </div>
              <div className="divide-y divide-[#E5E7EB]">
                {handlingFeeNotes!.map((entry, index) => (
                  <div
                    key={`${entry.name}-${index}`}
                    className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="m-0 truncate font-inter text-[13px] font-medium leading-snug text-foreground">
                        {entry.name}
                      </p>
                      {entry.note ? (
                        <p className="m-0 mt-0.5 whitespace-pre-line break-words font-inter text-[12px] font-normal leading-snug text-[#6B7280]">
                          {entry.note}
                        </p>
                      ) : null}
                    </div>
                    <p className="m-0 shrink-0 font-inter text-[13px] font-medium leading-snug tabular-nums text-foreground">
                      {currencySymbol}{formatCurrency(entry.amount)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      {paymentFee > 0 ? (
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground max-lg:text-[#747474]">
            Payment method fee<span className="hidden max-lg:inline">:</span>
          </span>
          <span className="font-inter text-sm font-normal tabular-nums text-foreground">
            {currencySymbol}{formatCurrency(paymentFee)}
          </span>
        </div>
      ) : null}
      {order.pricing?.discount ? (
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground max-lg:text-[#747474]">
            Discount<span className="hidden max-lg:inline">:</span>
          </span>
          <span className="font-inter text-sm font-normal tabular-nums text-foreground max-lg:text-[#047857]">
            −{currencySymbol}{formatCurrency(order.pricing.discount)}
          </span>
        </div>
      ) : null}
      {orderCoupons.map((coupon) => {
        const detail = formatOrderCouponDetail(coupon, currencySymbol)
        return (
          <div key={coupon.code} className="flex justify-between gap-4 max-lg:hidden">
            <span className="text-muted-foreground">Coupon ({coupon.code})</span>
            <span className="font-inter text-right text-sm font-normal text-foreground">
              {detail || 'Applied'}
            </span>
          </div>
        )
      })}
      {order.pricing?.totalTax ? (
        <div className="flex justify-between gap-4">
          <span className="text-muted-foreground max-lg:text-[#747474]">
            Tax<span className="hidden max-lg:inline">:</span>
          </span>
          <span className="font-inter text-sm font-normal tabular-nums text-foreground">
            {currencySymbol}{formatCurrency(order.pricing.totalTax)}
          </span>
        </div>
      ) : null}
      <div className="flex justify-between gap-4 border-t border-border pt-2 text-base max-lg:mt-3 max-lg:border-dashed max-lg:border-[#C1C1C1] max-lg:pt-4">
        <span className="font-inter font-semibold text-foreground">
          Total<span className="hidden max-lg:inline">:</span>
        </span>
        <span className="font-inter font-semibold tabular-nums text-foreground max-lg:text-lg">
          {currencySymbol}{formatCurrency(getOrderTotal(order))}
        </span>
      </div>
      {showAmountPaid || showDueOnDelivery ? (
        <div className="mt-2.5 hidden space-y-2 border-t border-[#E5E7EB] pt-3 max-lg:block">
          {showAmountPaid ? (
            <div className="flex justify-between gap-4">
              <span className="font-inter text-sm font-semibold text-[#2563EB]">Amount paid:</span>
              <span className="font-inter text-sm font-semibold tabular-nums text-[#2563EB]">
                {currencySymbol}{formatCurrency(amountPaid)}
              </span>
            </div>
          ) : null}
          {showDueOnDelivery ? (
            <div className="flex justify-between gap-4">
              <span className="font-inter text-sm text-[#747474]">Due on delivery:</span>
              <span className="font-inter text-sm font-medium tabular-nums text-foreground">
                {currencySymbol}{formatCurrency(dueOnDelivery)}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

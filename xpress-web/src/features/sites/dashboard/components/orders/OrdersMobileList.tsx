import type { StoreOrderListItem } from '@/features/sites/api/store-orders.schemas'
import { Checkbox } from '@/components/ui/checkbox'
import { OrderStatus } from '@/features/sites/components/OrderStatus'
import { PaymentStatusBadge } from '@/features/sites/components/PaymentStatusBadge'
import { isOrderCancelled } from '@/features/sites/lib/order-status'
import disabledShopifyIcon from '@/assets/images/disabled-shopify.png'
import shopifyIcon from '@/assets/images/shopify.png'
import { cn } from '@/lib/utils'
import { selectionToggleProps } from '../../hooks/usePageSelection'
import { hasCancellationRequested } from '../../lib/order-detail'
import {
  formatOrderListTime,
  getOrderItemQuantity,
  getOrderTotal,
  groupOrdersByDate,
} from '../../lib/orders-list'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

type OrdersMobileListProps = {
  orders: StoreOrderListItem[]
  onOrderClick: (orderId: string) => void
  selectedIds: Set<string>
  selectionDisabled?: boolean
  onToggleSelect: (orderId: string, shiftKey: boolean) => void
  className?: string
}

const formatListAmount = (amount: number, currencySymbol: string) =>
  `${currencySymbol}${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

export const OrdersMobileList = ({
  orders,
  onOrderClick,
  selectedIds,
  selectionDisabled = false,
  onToggleSelect,
  className,
}: OrdersMobileListProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const groups = groupOrdersByDate(orders)

  return (
    <div className={cn(className)}>
      {groups.map((group) => (
        <section key={group.date}>
          <div className="-mx-6 border-y border-[#E5E7EB] bg-[#F8F8F8] px-7 py-2.5 dark:border-border dark:bg-muted/40">
            <p className="font-inter text-[13px] text-black dark:text-foreground">{group.dateLabel}</p>
          </div>
          {group.orders.map((order, index) => {
            const customerName = order.customerInfo?.name?.trim()
            const itemCount = getOrderItemQuantity(order)
            const cancelled = isOrderCancelled(order.status)
            const cancellationRequested = hasCancellationRequested(order)
            const isLast = index === group.orders.length - 1
            const selected = selectedIds.has(order._id)

            return (
              <div key={order._id}>
                <div className="flex w-full items-start gap-2 bg-white px-1 py-5 dark:bg-background">
                  <div
                    className="flex shrink-0 items-center pt-3.5"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <Checkbox
                      checked={selected}
                      disabled={selectionDisabled}
                      aria-label={`Select order ${order.orderNumber}`}
                      {...selectionToggleProps(selectionDisabled, (shiftKey) =>
                        onToggleSelect(order._id, shiftKey),
                      )}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onOrderClick(order._id)}
                    className="flex min-w-0 flex-1 cursor-pointer gap-2.5 text-left"
                  >
                    <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#F3F4F6] dark:bg-muted">
                      <img
                        src={cancelled ? disabledShopifyIcon : shopifyIcon}
                        alt=""
                        className="size-10 object-contain"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="mb-1 font-inter text-base font-bold tabular-nums text-black dark:text-foreground">
                            {formatListAmount(getOrderTotal(order), currencySymbol)}
                          </p>
                          {customerName ? (
                            <p className="mb-1 truncate font-inter text-xs text-[#4B4B4B] dark:text-muted-foreground">
                              {customerName}
                            </p>
                          ) : null}
                          <p className="font-inter text-xs text-[#747474]">
                            {order.orderNumber} | {itemCount} item(s)
                          </p>
                        </div>
                        <p className="shrink-0 font-inter text-xs text-[#747474]">
                          {formatOrderListTime(order.orderDate)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {cancellationRequested ? (
                          <span className="inline-flex min-h-5 items-center rounded-full bg-[#FEF3C7] px-2 py-0.5 font-inter text-xs font-semibold text-[#B45309]">
                            Cancellation requested
                          </span>
                        ) : (
                          <OrderStatus
                            status={order.status}
                            variant="pill"
                            className="h-5 min-h-5 px-2 py-0.5 text-xs"
                          />
                        )}
                        <PaymentStatusBadge
                          status={order.paymentStatus ?? 'pending'}
                          className="h-5 rounded-full px-2 py-0.5 font-inter text-xs font-semibold"
                        />
                      </div>
                    </div>
                  </button>
                </div>
                {!isLast ? (
                  <div className="-mx-6 border-b border-[#E5E7EB] dark:border-border" />
                ) : null}
              </div>
            )
          })}
        </section>
      ))}
    </div>
  )
}

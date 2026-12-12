import { ChevronRightIcon, PlusIcon, ShoppingBagIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { siteDashboardPath } from '@/app/router/paths'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/common/EmptyState'
import { OrderStatus } from '@/features/sites/components/OrderStatus'
import { isOrderCancelled } from '@/features/sites/lib/order-status'
import { cn } from '@/lib/utils'
import type { ActiveOrder } from '../../lib/store-dashboard.types'
import { formatOrderDate } from '../../lib/store-dashboard.utils'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'

type ActiveOrdersListProps = {
  orders: ActiveOrder[]
  siteSlug: string
  onAddNewSale: () => void
  onOrderClick: (orderId: string) => void
}

export const ActiveOrdersList = ({
  orders,
  siteSlug,
  onAddNewSale,
  onOrderClick,
}: ActiveOrdersListProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  return (
  <section className="space-y-3 pb-[200px]" aria-labelledby="dashboard-active-orders-heading">
    <div className="flex items-center justify-between gap-2 px-0.5">
      <h2
        id="dashboard-active-orders-heading"
        className="font-bricolage text-base font-medium text-foreground"
      >
        Active Orders
        {orders.length > 0 && (
          <span className="ml-2 font-inter text-xs font-medium tabular-nums text-muted-foreground">
            ({orders.length})
          </span>
        )}
      </h2>
      {orders.length > 0 ? (
        <Button
          variant="outline"
          size="sm"
          className="h-9 rounded-full border-border bg-card px-4 font-plex text-sm font-normal shadow-none hover:bg-muted"
          asChild
        >
          <Link to={siteDashboardPath(siteSlug, 'orders')}>View all</Link>
        </Button>
      ) : null}
    </div>

    {orders.length === 0 ? (
      <EmptyState
        icon={ShoppingBagIcon}
        title="No active orders"
        description="New and in-progress orders show up here as customers check out."
        className="py-10"
        action={
          <Button onClick={onAddNewSale} size="sm">
            <PlusIcon aria-hidden="true" />
            New order
          </Button>
        }
      />
    ) : (
      <div className="dashboard-panel divide-y divide-border overflow-hidden !p-0">
        {orders.map((order) => {
          const itemLabel = order.itemCount === 1 ? '1 item' : `${order.itemCount} items`

          return (
            <button
              key={order.id}
              type="button"
              onClick={() => onOrderClick(order.id)}
              aria-label={`View order ${order.orderNumber} for ${order.customerName}`}
              className={cn(
                'relative w-full cursor-pointer overflow-hidden text-left',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                'min-h-11 px-3 py-3 sm:px-4',
                'transition-colors hover:bg-muted/50 dark:hover:bg-foreground/4',
                isOrderCancelled(order.status) && 'opacity-60',
              )}
            >
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {order.customerName}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {order.orderNumber} · {itemLabel} · {formatOrderDate(order.orderDate)}
                  </p>
                  <OrderStatus
                    status={order.status}
                    variant="pill"
                    className="mt-1.5 inline-flex"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <p className="font-inter text-sm font-semibold tabular-nums text-foreground sm:text-base">
                    {currencySymbol}{order.total.toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </button>
          )
        })}
      </div>
    )}
  </section>
  )
}

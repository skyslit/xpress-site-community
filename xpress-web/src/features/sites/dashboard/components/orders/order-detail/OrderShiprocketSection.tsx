import { ExternalLinkIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { StoreOrder } from '@/features/sites/api/store-orders.schemas'
import { cn } from '@/lib/utils'
import { formatShiprocketPackagingSummary } from '../../../lib/order-detail'
import { formatOrderDate } from '../../../lib/store-dashboard.utils'

type OrderShiprocketSectionProps = {
  order: StoreOrder
  providerLabel?: string
  className?: string
}

export const OrderShiprocketSection = ({ order, providerLabel, className }: OrderShiprocketSectionProps) => {
  const heading = providerLabel || order.shipmentProvider || 'Courier'
  const packagingSummary = formatShiprocketPackagingSummary(order)

  return (
    <section
      className={cn(
        'rounded-lg border border-violet-200 bg-violet-50/50 p-4 space-y-4 dark:border-violet-900/40 dark:bg-violet-950/20',
        className,
      )}
    >
      <div className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-violet-700 dark:text-violet-300">
          {heading} pickup scheduled
        </p>
        <p className="text-sm font-medium text-foreground">
          {order.pickupScheduledDate
            ? `Pickup scheduled for ${formatOrderDate(order.pickupScheduledDate)}`
            : 'Your shipment will be picked up soon'}
        </p>
      </div>

      <div className="space-y-3">
        <h3 className="text-sm font-medium text-foreground">What to do next</h3>

        <div className="flex gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-semibold text-white">
            1
          </span>
          <p className="text-sm text-muted-foreground">
            Pack your products within{' '}
            <span className="font-medium text-foreground">{packagingSummary}</span>.
          </p>
        </div>

        <div className="flex gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-semibold text-white">
            2
          </span>
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Print the shipping label and attach it to your package. Also print the manifest
              and have it signed by the pickup partner.
            </p>
            <div className="flex flex-wrap gap-2">
              {order.labelUrl ? (
                <Button type="button" variant="outline" size="sm" asChild>
                  <a href={order.labelUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon className="size-4" aria-hidden="true" />
                    Print label
                  </a>
                </Button>
              ) : null}
              {order.manifestUrl ? (
                <Button type="button" variant="outline" size="sm" asChild>
                  <a href={order.manifestUrl} target="_blank" rel="noopener noreferrer">
                    <ExternalLinkIcon className="size-4" aria-hidden="true" />
                    Print manifest
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-violet-600 text-xs font-semibold text-white">
            3
          </span>
          <p className="text-sm text-muted-foreground">
            Keep the package ready for pickup. Courier:{' '}
            <span className="font-medium text-foreground">
              {order.shippingSettings?.courier?.trim() || '—'}
            </span>
            {order.shippingSettings?.trackingId ? (
              <>
                {' '}
                · Tracking:{' '}
                <span className="font-medium text-foreground">
                  {order.shippingSettings.trackingId}
                </span>
              </>
            ) : null}
          </p>
        </div>
      </div>
    </section>
  )
}

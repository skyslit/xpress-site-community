import { ArrowRightIcon, ClockIcon, ShoppingCartIcon, StarIcon } from 'lucide-react'
import { LottieSvg } from 'lottie-react'
import boxOpenAnimation from '@/assets/lotties/box-open.json'
import notificationAnimation from '@/assets/lotties/notification.json'
import rupeeAnimation from '@/assets/lotties/rupee.json'
import { cn } from '@/lib/utils'
import type { ActionAlert, ActionAlertType } from '../../lib/store-dashboard.types'

type ActionCardStackProps = {
  alerts: ActionAlert[]
  onAlertClick: (alert: ActionAlert) => void
}

const ACTION_LOTTIES: Partial<Record<ActionAlertType, object>> = {
  new_orders: notificationAnimation,
  to_ship: boxOpenAnimation,
  unpaid: rupeeAnimation,
  awaiting_refund: rupeeAnimation,
}

const ACTION_FALLBACK_ICONS: Partial<Record<ActionAlertType, typeof ClockIcon>> = {
  cancellation_requested: ClockIcon,
  reviews: StarIcon,
  abandoned_carts: ShoppingCartIcon,
}

const ACTION_LABELS: Record<ActionAlertType, string> = {
  new_orders: 'New orders to confirm',
  to_ship: 'To be shipped',
  unpaid: 'Payments to be captured',
  cancellation_requested: 'Cancellation requested',
  awaiting_refund: 'Awaiting refund',
  reviews: 'Reviews to approve',
  abandoned_carts: 'Abandoned carts',
}

const formatActionCount = (count: number) =>
  count < 100 ? String(count).padStart(2, '0') : count.toLocaleString('en-IN')

const ActionCardIcon = ({ type }: { type: ActionAlertType }) => {
  const lottie = ACTION_LOTTIES[type]
  const FallbackIcon = ACTION_FALLBACK_ICONS[type]

  if (lottie) {
    return (
      <div className="dashboard-action-card__icon dashboard-action-card__icon--lottie">
        <LottieSvg
          src={lottie}
          autoplay
          loop
          className="dashboard-action-card__lottie"
          aria-hidden="true"
        />
      </div>
    )
  }

  if (!FallbackIcon) return null

  return (
    <div className="dashboard-action-card__icon">
      <FallbackIcon aria-hidden="true" />
    </div>
  )
}

export const ActionCardStack = ({ alerts, onAlertClick }: ActionCardStackProps) => (
    <section aria-labelledby="dashboard-action-alerts-heading" className="space-y-3 sm:space-y-4">
      <h2
        id="dashboard-action-alerts-heading"
        className="font-bricolage text-base font-medium text-[#292929] dark:text-foreground"
      >
        Take Action:
      </h2>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {alerts.map((alert) => (
          <button
            key={alert.type}
            type="button"
            onClick={() => onAlertClick(alert)}
            aria-label={`${ACTION_LABELS[alert.type]}, ${alert.count}`}
            className={cn(
              'relative w-full cursor-pointer overflow-hidden text-left',
              'transition-transform duration-150 ease-out hover:-translate-y-px active:scale-[0.99]',
              'motion-reduce:transform-none motion-reduce:transition-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
              `dashboard-action-card dashboard-action-card--${alert.type}`,
            )}
          >
            <div className="dashboard-action-card__header">
              <ActionCardIcon type={alert.type} />
              <p className="dashboard-action-card__label">{ACTION_LABELS[alert.type]}</p>
              <ArrowRightIcon className="dashboard-action-card__arrow" strokeWidth={2.25} aria-hidden="true" />
            </div>

            <p className="dashboard-action-card__count">{formatActionCount(alert.count)}</p>
          </button>
        ))}
      </div>
    </section>
)

import { ChevronRightIcon } from 'lucide-react'
import type { AbandonedCartListItem } from '@/features/sites/api/abandoned-carts.schemas'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { getInitialsFromName } from '@/lib/initials'
import { cn } from '@/lib/utils'
import { formatOrderListTime } from '../../lib/orders-list'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { formatCurrency } from '../../lib/store-dashboard.utils'

type AbandonedCartRowProps = {
  cart: AbandonedCartListItem
  onClick: () => void
  className?: string
}

export const AbandonedCartRow = ({
  cart,
  onClick,
  className,
}: AbandonedCartRowProps) => {
  const { currencySymbol } = useSiteDashboardContext()
  const customerName = cart.customerInfo?.name?.trim() || 'Guest'
  const email = cart.customerInfo?.email?.trim()
  const phone = cart.customerInfo?.phone?.trim()
  const contact = [email, phone].filter(Boolean).join(' · ')
  const itemLabel = cart.itemCount === 1 ? '1 item' : `${cart.itemCount} items`

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`View abandoned cart for ${customerName}`}
      className={cn(
        'flex w-full cursor-pointer items-center gap-3 px-3 py-3.5 text-left sm:gap-4 sm:px-4',
        'transition-colors hover:bg-muted/40',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        className,
      )}
    >
      <Avatar size="lg" className="bg-muted" aria-hidden="true">
        <AvatarFallback className="font-inter text-[11px] font-semibold tracking-wide sm:text-xs">
          {getInitialsFromName(customerName)}
        </AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-inter text-sm font-semibold text-foreground sm:text-[15px]">
              {customerName}
            </p>
            {contact ? (
              <p className="mt-0.5 truncate font-inter text-xs text-muted-foreground sm:text-[13px]">
                {contact}
              </p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <p className="font-inter text-sm font-semibold tabular-nums text-foreground sm:text-[15px]">
              {currencySymbol}{formatCurrency(cart.totalWithTax)}
            </p>
            <ChevronRightIcon
              className="size-4 text-muted-foreground/70"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="inline-flex items-center rounded-md bg-muted px-1.5 py-0.5 font-inter text-[11px] font-medium tabular-nums text-muted-foreground">
            {itemLabel}
          </span>
          {cart.updatedAt ? (
            <span className="font-inter text-[11px] text-muted-foreground">
              {formatOrderListTime(cart.updatedAt)}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  )
}

import { ShoppingCartIcon } from 'lucide-react'
import type { AbandonedCartListItem } from '@/features/sites/api/abandoned-carts.schemas'
import { EmptyState } from '@/components/common/EmptyState'
import { groupAbandonedCartsByDate } from '../../lib/abandoned-carts'
import { AbandonedCartRow } from './AbandonedCartRow'

type AbandonedCartsListProps = {
  carts: AbandonedCartListItem[]
  emptyMessage: string
  onCartClick: (cartId: string) => void
}

export const AbandonedCartsList = ({
  carts,
  emptyMessage,
  onCartClick,
}: AbandonedCartsListProps) => {
  if (carts.length === 0) {
    return (
      <EmptyState
        icon={ShoppingCartIcon}
        title="No abandoned carts"
        description={emptyMessage}
        className="py-14"
      />
    )
  }

  const groups = groupAbandonedCartsByDate(carts)

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.date} className="space-y-2">
          <div className="flex items-center gap-2 px-0.5">
            <h3 className="font-inter text-[13px] font-medium text-muted-foreground">
              {group.dateLabel}
            </h3>
            <span className="font-inter text-[11px] tabular-nums text-muted-foreground/80">
              {group.carts.length}
            </span>
          </div>

          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {group.carts.map((cart, index) => (
              <AbandonedCartRow
                key={cart._id}
                cart={cart}
                onClick={() => onCartClick(cart._id)}
                className={
                  index < group.carts.length - 1 ? 'border-b border-border' : undefined
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

import { cn } from '@/lib/utils'
import {
  COUPON_LIST_FILTERS,
  type CouponListFilter,
} from '@/features/sites/lib/discount-coupons'

type CouponFilterTabsProps = {
  value: CouponListFilter
  onChange: (value: CouponListFilter) => void
}

export const CouponFilterTabs = ({ value, onChange }: CouponFilterTabsProps) => (
  <div role="tablist" aria-label="Coupon status filters" className="flex flex-wrap items-center gap-2">
    {COUPON_LIST_FILTERS.map((tab) => {
      const active = value === tab.key
      return (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={active}
          onClick={() => onChange(tab.key)}
          className={cn(
            'cursor-pointer rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            active
              ? 'bg-muted text-foreground'
              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
          )}
        >
          {tab.label}
        </button>
      )
    })}
  </div>
)

import ticketOutlineIcon from '@/assets/icons/ticket-outline.svg'
import { cn } from '@/lib/utils'
import {
  couponStatusLabel,
  formatExpiryLabel,
  getCouponListStatus,
  type StoreCoupon,
} from '@/features/sites/lib/discount-coupons'

type CouponListCardProps = {
  coupon: StoreCoupon
  onClick: () => void
}

export const CouponListCard = ({ coupon, onClick }: CouponListCardProps) => {
  const status = getCouponListStatus(coupon)
  const isExpiredLike = status === 'expired' || status === 'archived'
  const expiryLabel = formatExpiryLabel(coupon)

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full cursor-pointer items-start gap-3 rounded-xl border border-border bg-card px-4 py-4 text-left shadow-sm transition-[border-color,box-shadow] hover:border-foreground/15 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        className="flex size-12 shrink-0 items-center justify-center rounded-full"
        style={{
          backgroundColor: isExpiredLike ? '#D1D5DB' : '#F97316',
        }}
      >
        <img
          src={ticketOutlineIcon}
          alt=""
          width={22}
          height={22}
          className="block size-[22px] shrink-0 brightness-0 invert"
          aria-hidden="true"
        />
      </span>

      <div className="min-w-0 flex-1 space-y-1.5">
        <p
          className={cn(
            'truncate text-sm font-medium',
            isExpiredLike ? 'text-[#999]' : 'text-foreground',
          )}
        >
          {coupon.code}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-foreground">
            <span
              className="inline-block size-1.5 shrink-0 rounded-full"
              style={{
                backgroundColor: status === 'active' ? '#22C55E' : '#9CA3AF',
              }}
              aria-hidden="true"
            />
            {couponStatusLabel(status)}
          </span>
          {status === 'active' ? (
            <span className="text-xs text-muted-foreground">
              {expiryLabel != null ? `Expires on ${expiryLabel}` : 'No expiry'}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  )
}

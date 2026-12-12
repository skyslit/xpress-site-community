import { useEffect, useRef, useState } from 'react'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  buildTermsLines,
  couponStatusLabel,
  formatDiscountHeadline,
  formatExpiryLabel,
  getCouponListStatus,
  type StoreCoupon,
} from '@/features/sites/lib/discount-coupons'
import { useSiteDashboardContext } from '../../../hooks/useSiteDashboardContext'

type CouponTicketCardProps = {
  coupon: StoreCoupon
}

export const CouponTicketCard = ({ coupon }: CouponTicketCardProps) => {
  const { currencySymbol } = useSiteDashboardContext()

  const [copyConfirmed, setCopyConfirmed] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const status = getCouponListStatus(coupon)
  const expiryLabel = formatExpiryLabel(coupon)
  const terms = buildTermsLines(coupon, currencySymbol)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(coupon.code)
      setCopyConfirmed(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => setCopyConfirmed(false), 2000)
    } catch {
      toast.error('Could not copy code')
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="space-y-3 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <p className="text-xs text-muted-foreground">
              Use <span className="font-medium text-foreground">{coupon.code}</span>
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-action sm:text-3xl">
              {formatDiscountHeadline(coupon, currencySymbol)}
            </h2>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="shrink-0 gap-1.5"
            onClick={() => void handleCopy()}
          >
            {copyConfirmed ? (
              <CheckIcon className="size-3.5 text-success" aria-hidden="true" />
            ) : (
              <CopyIcon className="size-3.5" aria-hidden="true" />
            )}
            {copyConfirmed ? 'Copied' : 'Copy'}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
          <span className="inline-flex items-center gap-1.5 text-foreground">
            <span
              className={cn(
                'size-1.5 rounded-full',
                status === 'active' ? 'bg-success' : 'bg-muted-foreground',
              )}
              aria-hidden="true"
            />
            {couponStatusLabel(status)}
          </span>
          <span className="text-muted-foreground">
            {expiryLabel != null ? `Expires on ${expiryLabel}` : 'No expiry'}
          </span>
        </div>
      </div>

      <div className="border-t border-dashed border-border px-4 py-4">
        <p className="mb-2 text-xs font-medium text-muted-foreground">Terms & Conditions</p>
        <ul className="space-y-1.5">
          {terms.map((line) => (
            <li key={line} className="flex gap-2 text-xs text-muted-foreground">
              <span className="mt-1.5 size-1 shrink-0 rounded-full bg-muted-foreground/60" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="border-t border-dashed border-border bg-muted/30 px-4 py-4 text-center">
        <p className="text-xl font-semibold tracking-[0.18em] text-action sm:text-2xl">
          {coupon.code}
        </p>
      </div>
    </div>
  )
}

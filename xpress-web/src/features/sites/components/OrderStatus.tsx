import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { getOrderStatusPresentation } from '../lib/order-status'

type OrderStatusProps = {
  status: string
  variant?: 'badge' | 'pill'
  className?: string
}

export const OrderStatus = ({ status, variant = 'pill', className }: OrderStatusProps) => {
  const { label, badgeVariant, pillClassName } = getOrderStatusPresentation(status)

  if (variant === 'badge') {
    return (
      <Badge variant={badgeVariant} className={className}>
        {label}
      </Badge>
    )
  }

  return (
    <span
      className={cn(
        'inline-flex min-h-[26px] shrink-0 items-center rounded-full border px-3 py-1 font-inter text-[13px] font-semibold',
        pillClassName,
        className,
      )}
    >
      {label}
    </span>
  )
}

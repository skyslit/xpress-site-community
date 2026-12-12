import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const PAYMENT_STATUS_STYLES: Record<
  string,
  { label: string; className: string; variant?: 'default' | 'secondary' | 'destructive' | 'outline' }
> = {
  pending: {
    label: 'Unpaid',
    className: 'border-dashed',
    variant: 'outline',
  },
  partially_paid: {
    label: 'Partially paid',
    className: 'bg-blue-500/10 text-blue-700 border-blue-500/30',
    variant: 'outline',
  },
  paid: {
    label: 'Paid',
    className: 'bg-success/15 text-success border-success/30',
    variant: 'outline',
  },
  failed: {
    label: 'Failed',
    variant: 'destructive',
    className: '',
  },
  refunded: {
    label: 'Refunded',
    className: 'bg-orange-500/10 text-orange-700 border-orange-500/30',
    variant: 'outline',
  },
  partially_refunded: {
    label: 'Partially refunded',
    className: 'bg-amber-500/10 text-amber-700 border-amber-500/30',
    variant: 'outline',
  },
}

type PaymentStatusBadgeProps = {
  status: string
  className?: string
}

export const PaymentStatusBadge = ({ status, className }: PaymentStatusBadgeProps) => {
  const normalized = status.toLowerCase().trim()
  const config = PAYMENT_STATUS_STYLES[normalized] ?? {
    label: status,
    variant: 'secondary' as const,
    className: '',
  }

  return (
    <Badge variant={config.variant ?? 'secondary'} className={cn(config.className, className)}>
      {config.label}
    </Badge>
  )
}

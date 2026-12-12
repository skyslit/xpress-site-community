export type OrderStatusBadgeVariant = 'default' | 'secondary' | 'destructive'

export type OrderStatusPresentation = {
  label: string
  badgeVariant: OrderStatusBadgeVariant
  pillClassName: string
}

/** Maps raw API order status to merchant-facing label + styles (Expo store-landing parity). */
export const getOrderStatusPresentation = (status: string): OrderStatusPresentation => {
  const normalized = status.toLowerCase().trim()

  if (normalized === 'delivered') {
    return {
      label: 'Delivered',
      badgeVariant: 'default',
      pillClassName: 'border-[#E5E7EB] bg-white text-[#6B7280]',
    }
  }

  if (normalized === 'cancelled' || normalized === 'canceled') {
    return {
      label: 'Cancelled',
      badgeVariant: 'destructive',
      pillClassName: 'border-transparent bg-[#F3F4F6] text-[#6B7280]',
    }
  }

  if (normalized === 'shipped') {
    return {
      label: 'To be Delivered',
      badgeVariant: 'secondary',
      pillClassName: 'border-[#E5E7EB] bg-white text-[#6B7280]',
    }
  }

  if (
    normalized === 'confirmed' ||
    normalized === 'ready_to_ship' ||
    normalized === 'ready to ship'
  ) {
    return {
      label: 'To be shipped',
      badgeVariant: 'secondary',
      pillClassName: 'border-transparent bg-[#EBF4FF] text-[#0B4BD6]',
    }
  }

  if (normalized === 'placed' || normalized === 'pending') {
    return {
      label: 'Unconfirmed',
      badgeVariant: 'secondary',
      pillClassName: 'border-transparent bg-[#FCF1EA] text-[#C63D00]',
    }
  }

  return {
    label: 'Pending Confirmation',
    badgeVariant: 'secondary',
    pillClassName: 'border-transparent bg-[#F3F4F6] text-[#6B7280]',
  }
}

export const isOrderCancelled = (status: string): boolean => {
  const normalized = status.toLowerCase().trim()
  return normalized === 'cancelled' || normalized === 'canceled'
}

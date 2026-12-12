import { isValid, parseISO } from 'date-fns'
import type {
  AbandonedCart,
  AbandonedCartListItem,
} from '@/features/sites/api/abandoned-carts.schemas'
import { getOrderDateGroupLabel } from './orders-list'

export function formatAbandonedCartAddress(cart: AbandonedCart): string | null {
  const address = cart.customerAddress
  if (!address) return null
  const parts = [address.address, address.city, address.state, address.pinCode, address.country]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
  return parts.length > 0 ? parts.join(', ') : null
}

export function groupAbandonedCartsByDate(carts: AbandonedCartListItem[]) {
  const grouped = new Map<string, AbandonedCartListItem[]>()

  for (const cart of carts) {
    const date = cart.updatedAt ? parseISO(cart.updatedAt) : null
    const key = date && isValid(date) ? date.toDateString() : 'Unknown'
    const list = grouped.get(key) ?? []
    list.push(cart)
    grouped.set(key, list)
  }

  return [...grouped.entries()]
    .map(([date, groupCarts]) => ({
      date,
      dateLabel: groupCarts[0]?.updatedAt
        ? getOrderDateGroupLabel(groupCarts[0].updatedAt)
        : date,
      carts: [...groupCarts].sort(
        (a, b) =>
          new Date(b.updatedAt ?? 0).getTime() - new Date(a.updatedAt ?? 0).getTime(),
      ),
    }))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
}

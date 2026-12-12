/**
 * Order status transition rules shared by updateOrderStatus.
 *
 * Active (non-terminal) orders follow the primary lifecycle buttons:
 *   placed → confirmed → shipped → delivered, plus cancel.
 * Terminal orders (delivered / cancelled / refunded) may be freely edited
 * via the detail "Edit order status" dialog — same as the merchant UI.
 */

export const ORDER_STATUSES = [
  'placed',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export const TERMINAL_ORDER_STATUSES = new Set<string>([
  'delivered',
  'cancelled',
  'refunded',
])

/** Lifecycle targets allowed from an active (non-terminal) status. */
const ACTIVE_TRANSITIONS: Record<string, ReadonlySet<string>> = {
  placed: new Set(['confirmed', 'cancelled']),
  confirmed: new Set(['shipped', 'cancelled']),
  shipped: new Set(['delivered', 'cancelled']),
}

export function normalizeOrderStatus(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
}

export function isKnownOrderStatus(status: string): status is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(status)
}

/**
 * Returns null when the transition is allowed.
 * Returns an error message when it should be rejected with 400.
 */
export function getOrderStatusTransitionError(
  fromRaw: unknown,
  toRaw: unknown,
): string | null {
  const from = normalizeOrderStatus(fromRaw)
  const to = normalizeOrderStatus(toRaw)

  if (!to) return 'Order status is required'
  if (!isKnownOrderStatus(to)) {
    return `Unsupported order status: ${to}`
  }

  // Idempotent no-op — caller should short-circuit side effects.
  if (from === to) return null

  // Detail "Edit order status" is only offered on terminal orders.
  if (TERMINAL_ORDER_STATUSES.has(from)) {
    return null
  }

  if (!isKnownOrderStatus(from)) {
    return `Cannot update order with unknown status: ${from || 'unknown'}`
  }

  const allowed = ACTIVE_TRANSITIONS[from]
  if (!allowed || !allowed.has(to)) {
    return `Cannot change order status from ${from} to ${to}`
  }

  return null
}

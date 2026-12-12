export type SalesPeriod = 'today' | 'last7days' | 'last30days' | 'thisMonth' | 'custom'

export type OrderFilter =
  | 'all'
  | 'unconfirmed'
  | 'unshipped'
  | 'unpaid'
  | 'cancelled'
  | 'cancellation_requested'
  | 'awaiting_refund'

export type OrderStatistics = {
  totalOrders: number
  totalValue: number
}

export type AnalyticsSummary = {
  uniqueSessions: number
  averageDurationFormatted: string
}

export type ActiveOrder = {
  id: string
  orderNumber: string
  customerName: string
  total: number
  status: string
  paymentStatus: string
  itemCount: number
  orderDate: string
}

export type ActionAlertType =
  | 'new_orders'
  | 'to_ship'
  | 'unpaid'
  | 'cancellation_requested'
  | 'awaiting_refund'
  | 'reviews'
  | 'abandoned_carts'

export type ActionAlert =
  | {
      type: Exclude<ActionAlertType, 'reviews' | 'abandoned_carts'>
      count: number
      filter: OrderFilter
    }
  | {
      type: 'reviews'
      count: number
    }
  | {
      type: 'abandoned_carts'
      count: number
    }

export type SetupTaskAction = 'upload-logo' | 'add-product' | 'edit-website' | 'share'

export type SetupTask = {
  id: string
  title: string
  stepNumber: number
  completed: boolean
  action: SetupTaskAction
}

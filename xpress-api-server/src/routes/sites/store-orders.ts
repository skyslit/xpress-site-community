import express from 'express'
import { xpressSecurity } from '@skyslit/xpress-defense'
import { deleteOrder } from '../../services/store-orders/delete-order'
import { getOrder } from '../../services/store-orders/get-order'
import {
  getOrderStatistics,
  getPendingOrders,
  listOrders,
} from '../../services/store-orders'
import { rejectOrderCancellation } from '../../services/store-orders/reject-cancellation'
import { updateOrderShipping } from '../../services/store-orders/update-order-shipping'
import { updateOrderStatus } from '../../services/store-orders/update-order-status'
import {
  listOrdersQuerySchema,
  orderIdParamSchema,
  orderStatisticsQuerySchema,
  patchOrderShippingBodySchema,
  rejectCancellationBodySchema,
  siteIdQuerySchema,
  updateOrderStatusBodySchema,
} from '../../services/store-orders/schemas'
import { getDb } from '../../db'

const router = express.Router()

/** Full order management (mutations + detail). */
const requireOrdersAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders'] },
])

/** Dashboard widgets need order list/stats without the Orders capability. */
const requireOrdersOrDashboardAccess = xpressSecurity.acl.expressAuthMiddleware([
  { urlPath: '*', access: 'authorized', requiredRoles: ['orders', 'dashboard'] },
])

function parseSiteIdQuery(req: express.Request): string | null {
  const parsed = siteIdQuerySchema.safeParse({
    siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
  })
  return parsed.success ? parsed.data.siteId : null
}

function parseOrderIdParam(req: express.Request): string | null {
  const parsed = orderIdParamSchema.safeParse({
    orderId: typeof req.params.orderId === 'string' ? req.params.orderId : '',
  })
  return parsed.success ? parsed.data.orderId : null
}

function serviceErrorStatus(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status?: unknown }).status
    if (typeof status === 'number') return status
  }
  return 500
}

router.get('/orders/pending', requireOrdersOrDashboardAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const result = await getPendingOrders(siteId)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching pending orders:', error)
    return res.status(500).json({ error: 'Failed to fetch pending orders' })
  }
})

router.get('/orders/shipped-count', requireOrdersOrDashboardAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    if (!siteId) {
      return res.status(400).json({ error: 'A valid siteId query parameter is required' })
    }

    const shippedCount = await getDb()
      .collection('orders')
      .countDocuments({ siteId, status: 'shipped' })

    return res.json({ shippedCount })
  } catch (error) {
    console.error('Error counting shipped orders:', error)
    return res.status(500).json({ error: 'Failed to count shipped orders' })
  }
})

router.get('/orders/statistics', requireOrdersOrDashboardAccess, async (req, res) => {
  try {
    const parsed = orderStatisticsQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      timeRange: typeof req.query.timeRange === 'string' ? req.query.timeRange : undefined,
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
      })
    }

    const result = await getOrderStatistics(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching order statistics:', error)
    return res.status(500).json({ error: 'Failed to fetch order statistics' })
  }
})

router.get('/orders', requireOrdersOrDashboardAccess, async (req, res) => {
  try {
    const parsed = listOrdersQuerySchema.safeParse({
      siteId: typeof req.query.siteId === 'string' ? req.query.siteId : '',
      page: typeof req.query.page === 'string' ? req.query.page : '1',
      limit: typeof req.query.limit === 'string' ? req.query.limit : '20',
      orderStatus: typeof req.query.orderStatus === 'string' ? req.query.orderStatus : undefined,
      paymentStatus:
        typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus : undefined,
      requestedCancellation:
        typeof req.query.requestedCancellation === 'string'
          ? req.query.requestedCancellation
          : undefined,
      awaitingRefund:
        typeof req.query.awaitingRefund === 'string' ? req.query.awaitingRefund : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      includeCounts:
        typeof req.query.includeCounts === 'string' ? req.query.includeCounts : undefined,
    })

    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'A valid siteId query parameter is required',
      })
    }

    const result = await listOrders(parsed.data)
    return res.json(result)
  } catch (error) {
    console.error('Error fetching orders:', error)
    return res.status(500).json({ error: 'Failed to fetch orders' })
  }
})

router.get('/orders/:orderId', requireOrdersAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const orderId = parseOrderIdParam(req)
    if (!siteId || !orderId) {
      return res.status(400).json({ error: 'Order ID and Site ID are required' })
    }

    const result = await getOrder(siteId, orderId)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error fetching order:', error)
    return res.status(500).json({ error: 'Failed to fetch order' })
  }
})

router.patch('/orders/:orderId', requireOrdersAccess, async (req, res) => {
  try {
    const orderId = parseOrderIdParam(req)
    if (!orderId) {
      return res.status(400).json({ error: 'Invalid Order ID format' })
    }

    const parsed = patchOrderShippingBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request body',
      })
    }

    const result = await updateOrderShipping(parsed.data.siteId, orderId, {
      courier: parsed.data.courier,
      trackingId: parsed.data.trackingId,
    })
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating shipping settings:', error)
    return res.status(500).json({ error: 'Failed to update shipping settings' })
  }
})

router.put('/orders/:orderId/update-status', requireOrdersAccess, async (req, res) => {
  try {
    const orderId = parseOrderIdParam(req)
    if (!orderId) {
      return res.status(400).json({ error: 'Invalid Order ID format' })
    }

    const parsed = updateOrderStatusBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request body',
      })
    }

    if (!parsed.data.status && !parsed.data.paymentStatus) {
      return res.status(400).json({ error: 'Either status or paymentStatus is required' })
    }

    const result = await updateOrderStatus(parsed.data.siteId, orderId, {
      status: parsed.data.status,
      paymentStatus: parsed.data.paymentStatus,
    })
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error updating order status:', error)
    return res.status(500).json({ error: 'Failed to update order status' })
  }
})

router.post('/orders/:orderId/reject-cancellation', requireOrdersAccess, async (req, res) => {
  try {
    const orderId = parseOrderIdParam(req)
    if (!orderId) {
      return res.status(400).json({ error: 'Invalid Order ID format' })
    }

    const parsed = rejectCancellationBodySchema.safeParse(req.body)
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid request body',
      })
    }

    const result = await rejectOrderCancellation(parsed.data.siteId, orderId, {
      rejectionReason: parsed.data.rejectionReason,
      rejectionReasonId: parsed.data.rejectionReasonId,
    })
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error rejecting cancellation request:', error)
    return res.status(500).json({ error: 'Failed to reject cancellation request' })
  }
})

router.delete('/orders/:orderId', requireOrdersAccess, async (req, res) => {
  try {
    const siteId = parseSiteIdQuery(req)
    const orderId = parseOrderIdParam(req)
    if (!siteId || !orderId) {
      return res.status(400).json({ error: 'Order ID and Site ID are required' })
    }

    const result = await deleteOrder(siteId, orderId)
    return res.json(result)
  } catch (error) {
    const status = serviceErrorStatus(error)
    if (status === 400 || status === 404) {
      return res.status(status).json({ error: (error as Error).message })
    }
    console.error('Error deleting order:', error)
    return res.status(500).json({ error: 'Failed to delete order' })
  }
})

export default router

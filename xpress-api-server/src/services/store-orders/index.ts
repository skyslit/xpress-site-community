import { ObjectId } from 'mongodb'
import moment from 'moment-timezone'
import { getDb } from '../../db'
import type { ListOrdersQuery, OrderStatisticsQuery } from './schemas'

const STORE_STATS_TZ = 'Asia/Kolkata'

type PendingCategory = 'awaitingConfirmation' | 'awaitingShipment' | 'awaitingDelivery'

type PendingOrderSummary = {
  _id: unknown
  orderNumber: unknown
  customerName: unknown
  customerEmail: unknown
  total: number
  status: unknown
  paymentStatus: unknown
  orderDate: unknown
  items: number
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export async function getPendingOrders(siteId: string) {
  const db = getDb()
  const ordersCollection = db.collection('orders')
  const sitesCollection = db.collection('sites')
  const productsCollection = db.collection('products')
  const categoriesCollection = db.collection('categories')
  const collectionsCollection = db.collection('collections')

  const siteData = await sitesCollection.findOne({ _id: new ObjectId(siteId) })
  const ecommerceEnabled = siteData?.ecommerceEnabled || false

  const pendingCategories: Record<
    PendingCategory,
    { statuses: string[]; paymentStatuses: string[] }
  > = {
    awaitingConfirmation: {
      statuses: ['placed'],
      paymentStatuses: ['pending', 'paid', 'failed'],
    },
    awaitingShipment: {
      statuses: ['confirmed'],
      paymentStatuses: [],
    },
    awaitingDelivery: {
      statuses: ['shipped'],
      paymentStatuses: ['paid'],
    },
  }

  const pendingOrders: Record<PendingCategory, PendingOrderSummary[]> = {
    awaitingConfirmation: [],
    awaitingShipment: [],
    awaitingDelivery: [],
  }

  for (const [category, criteria] of Object.entries(pendingCategories) as [
    PendingCategory,
    { statuses: string[]; paymentStatuses: string[] },
  ][]) {
    const query: Record<string, unknown> = {
      siteId,
      status: { $in: criteria.statuses },
    }

    if (criteria.paymentStatuses.length > 0) {
      query.paymentStatus = { $in: criteria.paymentStatuses }
    }

    const orders = await ordersCollection
      .find(query)
      .sort({ orderDate: -1 })
      .limit(10)
      .toArray()

    pendingOrders[category] = orders.map((order) => ({
      _id: order._id,
      orderNumber: order.orderNumber,
      customerName: order.customerInfo?.name,
      customerEmail: order.customerInfo?.email,
      total: order.pricing?.total || 0,
      status: order.status,
      paymentStatus: order.paymentStatus,
      orderDate: order.orderDate,
      items: Array.isArray(order.items) ? order.items.length : 0,
    }))
  }

  const [awaitingConfirmationCount, awaitingShipmentCount, awaitingDeliveryCount] =
    await Promise.all([
      ordersCollection.countDocuments({
        siteId,
        status: { $in: ['placed'] },
        paymentStatus: { $in: ['pending', 'paid', 'failed'] },
      }),
      ordersCollection.countDocuments({
        siteId,
        status: 'confirmed',
      }),
      ordersCollection.countDocuments({
        siteId,
        status: { $in: ['shipped'] },
        paymentStatus: { $in: ['paid'] },
      }),
    ])

  const totals = {
    awaitingConfirmation: awaitingConfirmationCount,
    awaitingShipment: awaitingShipmentCount,
    awaitingDelivery: awaitingDeliveryCount,
    totalPending:
      awaitingConfirmationCount + awaitingShipmentCount + awaitingDeliveryCount,
  }

  const [productsCount, categoriesCount, collectionsCount, pendingReviewsCount] =
    await Promise.all([
      productsCollection.countDocuments({ siteId }),
      categoriesCollection.countDocuments({ siteId }),
      collectionsCollection.countDocuments({ siteId }),
      db.collection('product_reviews').countDocuments({ siteId, status: 'pending' }),
    ])

  return {
    pendingOrders,
    totals,
    hasPendingOrders: totals.totalPending > 0,
    ecommerceEnabled,
    storeStats: {
      products: productsCount,
      categories: categoriesCount,
      collections: collectionsCount,
    },
    pendingReviewsCount,
  }
}

export async function listOrders(query: ListOrdersQuery) {
  const {
    siteId,
    page,
    limit,
    orderStatus,
    paymentStatus,
    requestedCancellation,
    awaitingRefund,
    search,
    includeCounts,
  } = query

  const ordersCollection = getDb().collection('orders')

  const filter: Record<string, unknown> = { siteId }

  if (requestedCancellation) {
    filter.requestedCancellation = true
    filter.status = { $nin: ['cancelled', 'pending'] }
  } else if (awaitingRefund) {
    filter.status = 'cancelled'
    filter.paymentStatus = 'paid'
  } else if (orderStatus && orderStatus !== 'all') {
    filter.status = orderStatus
  } else {
    filter.status = { $ne: 'pending' }
  }

  if (paymentStatus && paymentStatus !== 'all' && !awaitingRefund) {
    filter.paymentStatus = paymentStatus
    if (
      paymentStatus === 'pending' &&
      !orderStatus &&
      !requestedCancellation
    ) {
      filter.status = { $nin: ['cancelled', 'pending'] }
    }
  }

  if (search) {
    const escapedSearch = escapeRegex(search)
    filter.$or = [
      { orderNumber: { $regex: escapedSearch, $options: 'i' } },
      { 'customerInfo.name': { $regex: escapedSearch, $options: 'i' } },
      { 'customerInfo.email': { $regex: escapedSearch, $options: 'i' } },
    ]
  }

  const skip = (page - 1) * limit

  const orders = await ordersCollection
    .find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray()

  const totalCount = await ordersCollection.countDocuments(filter)
  const totalPages = Math.ceil(totalCount / limit)

  const transformedOrders = orders.map((order) => ({
    _id: order._id,
    orderNumber: order.orderNumber,
    customerInfo: order.customerInfo,
    deliveryAddress: order.deliveryAddress,
    paymentMethod: order.paymentMethod,
    items: Array.isArray(order.items)
      ? order.items.map((item: Record<string, unknown>) => ({
          productId: item.productId,
          name: item.name,
          quantity: item.quantity,
          price: item.price,
          image: item.image,
        }))
      : [],
    pricing: order.pricing,
    status: order.status,
    paymentStatus: order.paymentStatus,
    orderDate: order.orderDate,
    confirmedDate: order.confirmedDate,
    shippedDate: order.shippedDate,
    deliveredDate: order.deliveredDate,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    requestedCancellation: order.requestedCancellation,
    cancellationReason: order.cancellationReason,
    cancellationRequestedAt: order.cancellationRequestedAt,
    cancelledAt: order.cancelledAt,
  }))

  const response: {
    orders: typeof transformedOrders
    pagination: {
      currentPage: number
      totalPages: number
      totalCount: number
      hasMore: boolean
    }
    counts?: {
      all: number
      unconfirmed: number
      unshipped: number
      unpaid: number
      cancelled: number
      cancellationRequested: number
      awaitingRefund: number
    }
    pendingReviewsCount?: number
  } = {
    orders: transformedOrders,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasMore: page < totalPages,
    },
  }

  if (includeCounts) {
    const db = getDb()
    const baseFilter = { siteId, status: { $ne: 'pending' } }

    const [
      allCount,
      unconfirmedCount,
      unshippedCount,
      unpaidCount,
      cancelledCount,
      cancellationRequestedCount,
      awaitingRefundCount,
      pendingReviewsCount,
    ] = await Promise.all([
      ordersCollection.countDocuments(baseFilter),
      ordersCollection.countDocuments({ ...baseFilter, status: 'placed' }),
      ordersCollection.countDocuments({ ...baseFilter, status: 'confirmed' }),
      ordersCollection.countDocuments({
        ...baseFilter,
        paymentStatus: 'pending',
        status: { $nin: ['cancelled', 'pending'] },
      }),
      ordersCollection.countDocuments({ ...baseFilter, status: 'cancelled' }),
      ordersCollection.countDocuments({
        ...baseFilter,
        requestedCancellation: true,
        status: { $ne: 'cancelled' },
      }),
      ordersCollection.countDocuments({
        ...baseFilter,
        status: 'cancelled',
        paymentStatus: 'paid',
      }),
      db.collection('product_reviews').countDocuments({ siteId, status: 'pending' }),
    ])

    response.counts = {
      all: allCount,
      unconfirmed: unconfirmedCount,
      unshipped: unshippedCount,
      unpaid: unpaidCount,
      cancelled: cancelledCount,
      cancellationRequested: cancellationRequestedCount,
      awaitingRefund: awaitingRefundCount,
    }
    response.pendingReviewsCount = pendingReviewsCount
  }

  return response
}

export async function getOrderStatistics(query: OrderStatisticsQuery) {
  const { siteId, timeRange, startDate: startDateParam, endDate: endDateParam } = query
  const ordersCollection = getDb().collection('orders')

  let startDate: Date
  let endDate: Date = new Date()

  const explicitStart = startDateParam ? new Date(startDateParam) : null
  const explicitEnd = endDateParam ? new Date(endDateParam) : null
  const useExplicitRange =
    explicitStart &&
    explicitEnd &&
    !Number.isNaN(explicitStart.getTime()) &&
    !Number.isNaN(explicitEnd.getTime())

  if (useExplicitRange) {
    startDate = explicitStart
    endDate = explicitEnd
  } else {
    const z = moment.tz(STORE_STATS_TZ)
    switch (timeRange) {
      case 'today':
        startDate = z.clone().startOf('day').toDate()
        endDate = z.clone().endOf('day').toDate()
        break
      case 'week':
        startDate = z.clone().subtract(7, 'days').startOf('day').toDate()
        endDate = z.clone().endOf('day').toDate()
        break
      case 'month':
        startDate = z.clone().startOf('month').startOf('day').toDate()
        endDate = z.clone().endOf('day').toDate()
        break
      case 'year':
        startDate = z.clone().startOf('year').startOf('day').toDate()
        endDate = z.clone().endOf('day').toDate()
        break
      default:
        startDate = z.clone().startOf('day').toDate()
        endDate = z.clone().endOf('day').toDate()
    }
  }

  const orders = await ordersCollection
    .find({
      siteId,
      status: { $ne: 'pending' },
      orderDate: {
        $gte: startDate,
        $lte: endDate,
      },
    })
    .toArray()

  const salesOrders = orders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      o.status !== 'refunded' &&
      o.status !== 'failed' &&
      o.paymentStatus !== 'refunded' &&
      o.paymentStatus !== 'failed',
  )

  const totalOrders = salesOrders.length
  const totalValue = salesOrders.reduce((sum, order) => sum + (order.pricing?.total || 0), 0)
  const averageOrderValue = totalOrders > 0 ? totalValue / totalOrders : 0

  const statusBreakdown = orders.reduce(
    (acc, order) => {
      const status = (order.status as string) || 'unknown'
      acc[status] = (acc[status] || 0) + 1
      return acc
    },
    {} as Record<string, number>,
  )

  const paymentStatusBreakdown = orders.reduce(
    (acc, order) => {
      const paymentStatus = (order.paymentStatus as string) || 'unknown'
      acc[paymentStatus] = (acc[paymentStatus] || 0) + 1
      return acc
    },
    {} as Record<string, number>,
  )

  const recentOrders = await ordersCollection
    .find({ siteId })
    .sort({ orderDate: -1 })
    .limit(5)
    .toArray()

  return {
    statistics: {
      timeRange,
      dateRange: {
        start: startDate,
        end: endDate,
      },
      summary: {
        totalOrders,
        totalValue,
        averageOrderValue,
      },
      statusBreakdown,
      paymentStatusBreakdown,
      recentOrders: recentOrders.map((order) => ({
        _id: order._id,
        orderNumber: order.orderNumber,
        customerName: order.customerInfo?.name,
        total: order.pricing?.total || 0,
        status: order.status,
        paymentStatus: order.paymentStatus,
        orderDate: order.orderDate,
      })),
    },
  }
}

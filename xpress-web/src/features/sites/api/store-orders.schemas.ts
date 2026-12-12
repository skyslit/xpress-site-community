import { z } from 'zod'

export const orderCountsSchema = z.object({
  all: z.number(),
  unconfirmed: z.number(),
  unshipped: z.number(),
  unpaid: z.number(),
  cancelled: z.number(),
  cancellationRequested: z.number(),
  awaitingRefund: z.number(),
})

export type OrderCounts = z.infer<typeof orderCountsSchema>

export const ordersPaginationSchema = z.object({
  currentPage: z.number(),
  totalPages: z.number(),
  totalCount: z.number(),
  hasMore: z.boolean(),
})

export type OrdersPagination = z.infer<typeof ordersPaginationSchema>

const orderItemSchema = z.object({
  productId: z.unknown().optional(),
  name: z.string().optional(),
  quantity: z.number().optional(),
  price: z.number().optional(),
  finalPriceAfterTax: z.number().optional(),
  image: z.string().nullish(),
  extras: z.record(z.string(), z.unknown()).nullish(),
  appliedOfferId: z.string().nullish(),
  offerLabel: z.string().nullish(),
})

const orderPricingSchema = z.object({
  subtotal: z.number().optional(),
  shipping: z.number().optional(),
  deliveryFee: z.number().optional(),
  handlingFee: z.number().optional(),
  handlingFeeNotes: z
    .array(
      z.object({
        name: z.string(),
        amount: z.number(),
        note: z.string(),
      }),
    )
    .optional(),
  tax: z.number().optional(),
  totalTax: z.number().optional(),
  total: z.number().optional(),
  totalWithTax: z.number().optional(),
  discount: z.number().optional(),
  paymentFee: z.number().optional(),
  amountDueNow: z.number().optional(),
  payOnDeliveryAmount: z.number().optional(),
})

export const storeOrderSchema = z.object({
  _id: z.string(),
  siteId: z.string().optional(),
  origin: z.string().optional(),
  orderNumber: z.string(),
  customerInfo: z
    .object({
      name: z.string().nullish(),
      email: z.string().nullish(),
      phone: z.string().nullish(),
    })
    .nullish(),
  deliveryAddress: z
    .object({
      name: z.string().nullish(),
      address: z.string().nullish(),
      city: z.string().nullish(),
      state: z.string().nullish(),
      country: z.string().nullish(),
      pinCode: z.string().nullish(),
      phone: z.string().nullish(),
      secondaryPhone: z.string().nullish(),
    })
    .nullish(),
  paymentMethod: z
    .object({
      type: z.string().nullish(),
      name: z.string().nullish(),
      transactionId: z.string().nullish(),
      prepaymentMethod: z
        .object({
          type: z.string().nullish(),
          name: z.string().nullish(),
        })
        .optional(),
    })
    .nullish(),
  deliveryMeta: z
    .object({
      deliveryOptionTitle: z.string().nullish(),
      expectedDeliveryDate: z.string().nullish(),
      trackingId: z.string().nullish(),
      totalWeightGrams: z.number().optional(),
    })
    .nullish(),
  shippingSettings: z
    .object({
      courier: z.string().nullish(),
      trackingId: z.string().nullish(),
    })
    .nullish(),
  items: z.array(orderItemSchema.extend({ isDigital: z.boolean().optional() })).optional(),
  pricing: orderPricingSchema.nullish(),
  status: z.string(),
  paymentStatus: z.string().nullish(),
  customerNote: z.string().nullish(),
  orderDate: z.string(),
  confirmedDate: z.string().nullish(),
  shippedDate: z.string().nullish(),
  deliveredDate: z.string().nullish(),
  cancelledAt: z.string().nullish(),
  requestedCancellation: z.boolean().optional(),
  cancellationReason: z.string().nullish(),
  cancellationRequestedAt: z.string().nullish(),
  cancellationRejectionReason: z.string().nullish(),
  cancellationRejectedAt: z.string().nullish(),
  invoiceGenerated: z.boolean().optional(),
  shipmentProvider: z.string().nullish(),
  labelUrl: z.string().nullish(),
  manifestUrl: z.string().nullish(),
  pickupScheduledDate: z.string().nullish(),
  shippingWeight: z.union([z.number(), z.string()]).optional(),
  shippingLength: z.number().optional(),
  shippingBreadth: z.number().optional(),
  shippingHeight: z.number().optional(),
  shippingBoxName: z.string().nullish(),
  coupons: z
    .array(
      z.object({
        code: z.string().optional(),
        discountType: z.string().optional(),
        discountAmount: z.number().optional(),
      }),
    )
    .nullish(),
  offersApplied: z
    .array(
      z.looseObject({
        id: z.string().optional(),
        type: z.string().optional(),
        offerId: z.string().optional(),
        name: z.string().optional(),
        comboPrice: z.number().optional(),
        discount: z.number().optional(),
      }),
    )
    .nullish()
    .catch(undefined),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})
export type StoreOrder = z.infer<typeof storeOrderSchema>

/** Fields needed for orders list table + dashboard active orders. */
export const storeOrderListItemSchema = storeOrderSchema.pick({
  _id: true,
  orderNumber: true,
  customerInfo: true,
  items: true,
  pricing: true,
  status: true,
  paymentStatus: true,
  orderDate: true,
  requestedCancellation: true,
})

export type StoreOrderListItem = z.infer<typeof storeOrderListItemSchema>

export const ordersListResponseSchema = z.object({
  orders: z.array(storeOrderListItemSchema),
  pagination: ordersPaginationSchema.optional(),
  counts: orderCountsSchema.optional(),
  pendingReviewsCount: z.number().optional(),
})

export type OrdersListResponse = z.infer<typeof ordersListResponseSchema>

/** Only the fields the store dashboard sales panel uses. */
export const orderStatisticsResponseSchema = z.object({
  statistics: z.object({
    summary: z.object({
      totalOrders: z.number(),
      totalValue: z.number(),
    }),
  }),
})

export type OrderStatisticsResponse = z.infer<typeof orderStatisticsResponseSchema>

export type ListOrdersParams = {
  page?: number
  limit?: number
  search?: string
  orderStatus?: string
  paymentStatus?: string
  requestedCancellation?: boolean
  awaitingRefund?: boolean
  includeCounts?: boolean
}

export const orderDetailResponseSchema = z.object({
  order: storeOrderSchema,
})

export type OrderDetailResponse = z.infer<typeof orderDetailResponseSchema>

export const updateOrderStatusResponseSchema = z.object({
  message: z.string(),
  updatedAt: z.string(),
  order: storeOrderSchema,
})

export type UpdateOrderStatusResponse = z.infer<typeof updateOrderStatusResponseSchema>

export const rejectCancellationResponseSchema = z.object({
  message: z.string(),
  updatedAt: z.string(),
  cancellationRejectedAt: z.string(),
})

export type RejectCancellationResponse = z.infer<typeof rejectCancellationResponseSchema>

export const patchOrderShippingResponseSchema = z.object({
  success: z.boolean(),
  shippingSettings: z.object({
    courier: z.string().optional(),
    trackingId: z.string().optional(),
  }),
  updatedAt: z.string(),
})

export type PatchOrderShippingResponse = z.infer<typeof patchOrderShippingResponseSchema>

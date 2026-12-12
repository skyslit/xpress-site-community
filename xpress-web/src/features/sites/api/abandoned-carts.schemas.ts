import { z } from 'zod'

export const abandonedCartsPaginationSchema = z.object({
  currentPage: z.number(),
  totalPages: z.number(),
  totalCount: z.number(),
  hasMore: z.boolean(),
})

const abandonedCartListItemSchema = z.object({
  _id: z.string(),
  updatedAt: z.string().nullish(),
  customerInfo: z
    .object({
      name: z.string().nullish(),
      email: z.string().nullish(),
      phone: z.string().nullish(),
    })
    .nullish(),
  itemCount: z.number(),
  totalWithTax: z.number(),
})

export type AbandonedCartListItem = z.infer<typeof abandonedCartListItemSchema>

export const abandonedCartsListResponseSchema = z.object({
  carts: z.array(abandonedCartListItemSchema),
  pagination: abandonedCartsPaginationSchema,
})

export type AbandonedCartsListResponse = z.infer<typeof abandonedCartsListResponseSchema>

export type ListAbandonedCartsParams = {
  page?: number
  limit?: number
  search?: string
}

const abandonedCartItemSchema = z.object({
  productId: z.unknown().optional(),
  name: z.string().optional(),
  quantity: z.number().optional(),
  price: z.number().optional(),
  finalPriceAfterTax: z.number().optional(),
  image: z.string().nullish(),
  extras: z.record(z.string(), z.unknown()).nullish(),
  offerLabel: z.string().nullish(),
  normalizedProduct: z
    .object({
      isDigital: z.boolean().optional(),
    })
    .nullish(),
})

export const abandonedCartSchema = z.object({
  _id: z.string(),
  siteId: z.string().optional(),
  createdAt: z.string().nullish(),
  updatedAt: z.string().nullish(),
  customerAddress: z
    .object({
      name: z.string().nullish(),
      email: z.string().nullish(),
      phone: z.string().nullish(),
      secondaryPhone: z.string().nullish(),
      address: z.string().nullish(),
      city: z.string().nullish(),
      state: z.string().nullish(),
      country: z.string().nullish(),
      pinCode: z.string().nullish(),
    })
    .nullish(),
  items: z.array(abandonedCartItemSchema).min(1),
  subtotal: z.number().optional(),
  totalTax: z.number().optional(),
  totalWithTax: z.number().optional(),
  deliveryFee: z.number().optional(),
  handlingFee: z.number().optional(),
  paymentFee: z.number().optional(),
  discount: z.number().optional(),
})

export type AbandonedCart = z.infer<typeof abandonedCartSchema>

export const abandonedCartDetailResponseSchema = z.object({
  cart: abandonedCartSchema,
})

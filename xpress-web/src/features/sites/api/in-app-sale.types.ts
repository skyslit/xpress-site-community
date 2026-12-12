import { z } from 'zod'

const optionalString = z
  .string()
  .nullish()
  .transform((v) => v ?? '')

export const inAppSaleCustomerAddressSchema = z.object({
  name: optionalString,
  email: optionalString,
  phone: optionalString,
  secondaryPhone: optionalString,
  address: optionalString,
  city: optionalString,
  country: optionalString,
  state: optionalString,
  pinCode: optionalString,
})

export type InAppSaleCustomerAddress = z.infer<typeof inAppSaleCustomerAddressSchema>

export const inAppSaleCartItemSchema = z.object({
  productId: z.string(),
  quantity: z.number(),
  extras: z.record(z.string(), z.string()).nullish().transform((v) => v ?? {}),
  customPrice: z.number().nullish(),
  price: z.number(),
  finalPriceAfterTax: z.number().nullish(),
  name: z.string(),
  image: z.string().nullish(),
  normalizedProduct: z
    .object({
      isDigital: z.boolean().optional(),
      inStock: z.boolean().optional(),
      customisationLabel: z.string().nullish(),
      price: z.number().nullish(),
    })
    .nullish(),
})

export type InAppSaleCartItem = z.infer<typeof inAppSaleCartItemSchema>

export const inAppSaleCartSchema = z.object({
  _id: z.string(),
  siteId: z.string(),
  items: z.array(inAppSaleCartItemSchema).default([]),
  total: z.number(),
  subtotal: z.number(),
  totalTax: z.number(),
  totalWithTax: z.number(),
  deliveryFee: z.number(),
  handlingFee: z.number().nullish(),
  customerAddress: inAppSaleCustomerAddressSchema.nullish(),
  deliveryOptionsWithFees: z
    .array(
      z.object({
        id: z.string(),
        title: z.string(),
        description: optionalString,
        deliveryFee: z.number(),
        expectedDeliveryDate: optionalString,
      }),
    )
    .nullish(),
  selectedDeliveryOptionId: z.string().nullish(),
  selectedPaymentMethodId: z.string().nullish(),
  paymentFee: z.number().nullish(),
  paymentFeeDisabled: z.boolean().nullish(),
  paymentMethods: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        description: optionalString,
      }),
    )
    .nullish(),
  amountDueNow: z.number().nullish(),
  payOnDeliveryAmount: z.number().nullish(),
  coupons: z
    .array(
      z.object({
        code: z.string(),
        discountType: z.string().nullish(),
        discountAmount: z.number().nullish(),
      }),
    )
    .nullish(),
  discount: z.number().nullish(),
})

export type InAppSaleCart = z.infer<typeof inAppSaleCartSchema>

export const createOrderResultSchema = z.object({
  orderId: z.string(),
  orderNumber: z.string(),
  nextUrl: z.string(),
})

export type CreateOrderResult = z.infer<typeof createOrderResultSchema>

export type CheckoutContextMode =
  | 'update-location'
  | 'update-delivery-option'
  | 'update-payment-fee-disabled'

export type InAppSaleApiError = Error & {
  code?: string
}

export const CHECKOUT_ERROR_CODES = [
  'qty_mismatch_checkout',
  'price_mismatch_checkout',
  'cart_mismatch_checkout',
  'coupon_invalid_checkout',
] as const

export function getCheckoutErrorMessage(error: unknown): string {
  const err = error as InAppSaleApiError
  if (err?.code && CHECKOUT_ERROR_CODES.includes(err.code as (typeof CHECKOUT_ERROR_CODES)[number])) {
    return err.message || 'Cart has changed. Please review your items and try again.'
  }
  return err instanceof Error ? err.message : 'Something went wrong'
}

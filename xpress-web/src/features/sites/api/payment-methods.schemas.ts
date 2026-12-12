import { z } from 'zod'

export const chargeTypeSchema = z.enum(['fixed', 'percentage'])

/** First-party / coupon-limited method ids. Catalog plugins use arbitrary string ids. */
export const paymentMethodIdSchema = z.enum(['cod', 'razorpay', 'upi'])

export const supportedPaymentSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
  description: z.string().optional(),
})

export const acceptedPaymentSchema = z.union([
  z.string().trim().min(1),
  supportedPaymentSchema,
])

export const paymentMethodSchema = z.looseObject({
  id: z.string().trim().min(1),
  name: z.string().min(1),
  description: z.string().optional().default(''),
  label: z.string().optional(),
  isEnabled: z.boolean(),
  isConnected: z.boolean(),
  icon: z.string().optional(),
  features: z.array(z.string()).optional().default([]),
  upiId: z.string().optional(),
  upiRequireTransactionId: z.boolean().optional().default(false),
  extraChargeEnabled: z.boolean().optional().default(false),
  extraChargeType: chargeTypeSchema.optional().default('fixed'),
  extraChargeValue: z.number().optional().default(50),
  prePaymentEnabled: z.boolean().optional().default(false),
  prePaymentType: chargeTypeSchema.optional().default('percentage'),
  prePaymentValue: z.number().optional().default(10),
  sortOrder: z.number().optional(),
  acceptedPayments: z.array(acceptedPaymentSchema).optional(),
})

export const paymentMethodsResponseSchema = z.object({
  paymentMethods: z.array(z.unknown()).transform((items) =>
    items.flatMap((item) => {
      const parsed = paymentMethodSchema.safeParse(item)
      return parsed.success ? [parsed.data] : []
    }),
  ),
})

export const paymentMethodCatalogItemSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  label: z.string().optional().default(''),
  description: z.string().optional().default(''),
  icon: z.string().optional().default('card-outline'),
  features: z.array(z.string()).optional().default([]),
  supportedPayments: z.array(supportedPaymentSchema).optional().default([]),
})

export const paymentMethodCatalogResponseSchema = z.object({
  paymentMethods: z.array(z.unknown()).transform((items) =>
    items.flatMap((item) => {
      const parsed = paymentMethodCatalogItemSchema.safeParse(item)
      return parsed.success ? [parsed.data] : []
    }),
  ),
})

export const paymentIntegrationStatusSchema = z.object({
  connected: z.boolean(),
})

export const paymentIntegrationConnectSchema = z.object({
  url: z.string().url(),
})

export type ChargeType = z.infer<typeof chargeTypeSchema>
export type KnownPaymentMethodId = z.infer<typeof paymentMethodIdSchema>
export type SupportedPayment = z.infer<typeof supportedPaymentSchema>
export type PaymentMethod = z.infer<typeof paymentMethodSchema>
export type PaymentMethodCatalogItem = z.infer<typeof paymentMethodCatalogItemSchema>
export type PluginConnectionStatus = {
  connected: boolean
  known: boolean
}

import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export const chargeTypeSchema = z.enum(['fixed', 'percentage'])

export const supportedPaymentSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().min(1),
  description: z.string().optional(),
})

export const acceptedPaymentSchema = z.union([
  z.string().trim().min(1),
  supportedPaymentSchema,
])

export const paymentMethodSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string().optional(),
    label: z.string().optional(),
    isEnabled: z.boolean(),
    isConnected: z.boolean(),
    icon: z.string().optional(),
    features: z.array(z.string()).optional(),
    upiId: z.string().optional(),
    upiRequireTransactionId: z.boolean().optional(),
    extraChargeEnabled: z.boolean().optional(),
    extraChargeType: chargeTypeSchema.optional(),
    extraChargeValue: z.number().optional(),
    prePaymentEnabled: z.boolean().optional(),
    prePaymentType: chargeTypeSchema.optional(),
    prePaymentValue: z.number().optional(),
    sortOrder: z.number().optional(),
    acceptedPayments: z.array(acceptedPaymentSchema).optional(),
  })
  .passthrough()

export const paymentMethodsArraySchema = z.array(paymentMethodSchema)

export const putPaymentMethodsBodySchema = z.object({
  paymentMethods: paymentMethodsArraySchema,
})

export const razorpayCredentialsBodySchema = z.object({
  keyId: z.string().trim().min(1, 'Key ID is required'),
  keySecret: z.string().trim().min(1, 'Key Secret is required'),
})

export const upiCredentialsBodySchema = z.object({
  upiId: z.string().trim().min(1, 'UPI ID or Phone Number is required'),
})

export { siteIdQuerySchema }

export type PaymentMethodRecord = z.infer<typeof paymentMethodSchema>

export const DEFAULT_PAYMENT_METHODS: PaymentMethodRecord[] = [
  {
    id: 'cod',
    name: 'Cash on Delivery',
    description: 'Collect payment when order is delivered',
    isEnabled: true,
    isConnected: true,
    icon: 'cash-outline',
    extraChargeEnabled: false,
    extraChargeType: 'fixed',
    extraChargeValue: 50,
    prePaymentEnabled: false,
    prePaymentType: 'percentage',
    prePaymentValue: 10,
  },
  {
    id: 'upi',
    name: 'UPI Payments',
    description: 'Accept payments via UPI apps like Google Pay, PhonePe, Paytm',
    isEnabled: false,
    isConnected: false,
    icon: 'phone-portrait-outline',
    features: ['Google Pay', 'PhonePe', 'Paytm', 'BHIM UPI'],
    upiRequireTransactionId: false,
    extraChargeEnabled: false,
    extraChargeType: 'fixed',
    extraChargeValue: 50,
  },
  {
    id: 'razorpay',
    name: 'Razorpay',
    description: 'Accept online payments via UPI, cards & net banking',
    isEnabled: false,
    isConnected: false,
    icon: 'card-outline',
    features: ['UPI', 'Credit Card', 'Net Banking'],
    extraChargeEnabled: false,
    extraChargeType: 'fixed',
    extraChargeValue: 50,
  },
]

import { z } from 'zod'

const subscriptionNotesSchema = z.looseObject({
  plan: z.string().optional(),
  price: z.union([z.number(), z.string()]).optional(),
  frequency: z.string().optional(),
})

const customerSubscriptionSchema = z.looseObject({
  status: z.string().nullable().optional(),
  current_end: z.number().nullable().optional(),
  notes: subscriptionNotesSchema.optional(),
})

const customerSchema = z.looseObject({
  _id: z.union([z.string(), z.looseObject({})]).optional(),
  subscription: customerSubscriptionSchema.optional(),
  manualPay: z.boolean().optional(),
  userCancelled: z.boolean().optional(),
})

export const subscriptionStateSchema = z.looseObject({
  customer: customerSchema.nullable().optional(),
  isTrialMode: z.boolean(),
  trialDaysRemaining: z.number().nullable(),
  isTrialExpired: z.boolean(),
  isExpired: z.boolean(),
  blockAppUsage: z.boolean(),
  hasSubscription: z.boolean(),
  showBanner: z.boolean(),
  subscriptionStatus: z.string().nullable().optional(),
  isExpiringSoon: z.boolean().optional(),
  expiryInDays: z.number().nullable().optional(),
  expiredAgoInDays: z.number().nullable().optional(),
  paymentStatus: z.enum(['pending', 'success', 'failed']).optional(),
  autoPay: z.boolean().optional(),
})

export type SubscriptionState = z.infer<typeof subscriptionStateSchema>

export const syncSubscriptionResponseSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
})

export const liveStatusResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
})

export const cancelSubscriptionResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
})

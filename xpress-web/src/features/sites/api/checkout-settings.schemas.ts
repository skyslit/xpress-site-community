import { z } from 'zod'

export const CHECKOUT_NOTE_MAX_LENGTH = 500

export const checkoutSettingsSchema = z.object({
  enableCheckoutNote: z.boolean(),
  checkoutNote: z
    .string()
    .max(
      CHECKOUT_NOTE_MAX_LENGTH,
      `Custom message must be ${CHECKOUT_NOTE_MAX_LENGTH} characters or fewer`,
    ),
  allowCustomerNote: z.boolean(),
  makeEmailOptional: z.boolean(),
  enableSecondaryPhone: z.boolean(),
  secondaryPhoneRequired: z.boolean(),
})

export const checkoutSettingsResponseSchema = z.object({
  checkoutSettings: checkoutSettingsSchema,
})

export type CheckoutSettings = z.infer<typeof checkoutSettingsSchema>

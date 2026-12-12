import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export const CHECKOUT_NOTE_MAX_LENGTH = 500

export { siteIdQuerySchema }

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

export const putCheckoutSettingsBodySchema = z.object({
  checkoutSettings: checkoutSettingsSchema.partial({
    allowCustomerNote: true,
    makeEmailOptional: true,
    enableSecondaryPhone: true,
    secondaryPhoneRequired: true,
  }),
})

export type CheckoutSettings = z.infer<typeof checkoutSettingsSchema>

export const DEFAULT_CHECKOUT_SETTINGS: CheckoutSettings = {
  enableCheckoutNote: false,
  checkoutNote: '',
  allowCustomerNote: true,
  makeEmailOptional: false,
  enableSecondaryPhone: false,
  secondaryPhoneRequired: false,
}

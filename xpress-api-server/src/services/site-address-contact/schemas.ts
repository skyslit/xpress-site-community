import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

const contactEmailSchema = z
  .string()
  .trim()
  .pipe(z.union([z.literal(''), z.email('Please enter a valid email address')]))

const contactPhoneSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\D/g, ''))
  .refine(
    (digits) => digits === '' || (digits.length >= 7 && digits.length <= 15),
    'Please enter a valid phone number (7–15 digits)',
  )

export const addressContactSchema = z.object({
  address: z.object({
    addressLine1: z.string().trim(),
    addressLine2: z.string().trim(),
    city: z.string().trim(),
    state: z.string().trim(),
    pin: z.string().trim(),
  }),
  contact: z.object({
    email: contactEmailSchema,
    phone: contactPhoneSchema,
  }),
})

export const putAddressContactBodySchema = z.object({
  addressContact: addressContactSchema,
})

export type AddressContact = z.infer<typeof addressContactSchema>

export class AddressContactError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'AddressContactError'
    this.status = status
  }
}

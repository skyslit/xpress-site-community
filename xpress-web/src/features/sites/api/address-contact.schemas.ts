import { z } from 'zod'

export const addressContactSchema = z.object({
  address: z.object({
    addressLine1: z.string(),
    addressLine2: z.string(),
    city: z.string(),
    state: z.string(),
    pin: z.string(),
  }),
  contact: z.object({
    email: z.string(),
    phone: z.string(),
  }),
})

export const addressContactResponseSchema = z.object({
  addressContact: addressContactSchema,
})

export type AddressContact = z.infer<typeof addressContactSchema>

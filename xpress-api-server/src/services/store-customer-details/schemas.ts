import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const listCustomersQuerySchema = siteIdQuerySchema.extend({
  limit: z.coerce.number().int().min(1).max(2000).optional().default(1000),
})

export const saveCustomerBodySchema = z.object({
  siteId: z.string().regex(/^[a-f\d]{24}$/i, 'A valid siteId is required'),
  customerInfo: z.object({
    name: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
    secondaryPhone: z.string().optional(),
  }),
  deliveryAddress: z
    .object({
      name: z.string().optional(),
      address: z.string().optional(),
      city: z.string().optional(),
      state: z.string().optional(),
      pinCode: z.string().optional(),
      country: z.string().optional(),
      phone: z.string().optional(),
    })
    .optional(),
})

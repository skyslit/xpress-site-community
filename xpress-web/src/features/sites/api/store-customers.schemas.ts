import { z } from 'zod'

export const savedCustomerSchema = z.object({
  _id: z.string(),
  siteId: z.string().optional(),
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
      country: z.string().optional(),
      pinCode: z.string().optional(),
      phone: z.string().optional(),
    })
    .optional(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
})

export type SavedCustomer = z.infer<typeof savedCustomerSchema>

export const customerDetailsListResponseSchema = z.object({
  customerDetails: z.array(savedCustomerSchema),
})

export const saveCustomerResponseSchema = z.object({
  customerDetail: savedCustomerSchema,
})

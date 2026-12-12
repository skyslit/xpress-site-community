import { z } from 'zod'

export const deleteRequestBodySchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Please enter a valid email address'),
  reason: z.string().trim().min(10, 'Please provide a more detailed reason (at least 10 characters)'),
})

export type DeleteRequestBody = z.infer<typeof deleteRequestBodySchema>

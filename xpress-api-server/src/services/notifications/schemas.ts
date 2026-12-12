import { z } from 'zod'

const siteIdSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required')

export const listNotificationsQuerySchema = z.object({
  siteId: siteIdSchema,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
})

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>

export const lastUserCheckedQuerySchema = z.object({
  siteId: siteIdSchema,
})

export type LastUserCheckedQuery = z.infer<typeof lastUserCheckedQuerySchema>

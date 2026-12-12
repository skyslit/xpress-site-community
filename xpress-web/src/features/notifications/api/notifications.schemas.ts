import { z } from 'zod'

export const notificationCardTypeSchema = z.enum([
  'default',
  'product_view',
  'domain_renewal',
  'subscription_alert',
  'preview_otp',
])

export type NotificationCardType = z.infer<typeof notificationCardTypeSchema>

export const notificationItemSchema = z.object({
  _id: z.string(),
  siteId: z.string(),
  title: z.string(),
  message: z.string(),
  cardType: notificationCardTypeSchema.catch('default'),
  action: z.string().nullable().optional(),
  notificationKey: z.string().nullable().optional(),
  expiryAt: z.string().nullable().optional(),
  payload: z.record(z.string(), z.unknown()).nullable().optional(),
  lastUpdatedAt: z.string().nullable().optional(),
})

export type NotificationItem = z.infer<typeof notificationItemSchema>

export const notificationsPaginationSchema = z.object({
  currentPage: z.number(),
  totalPages: z.number(),
  totalCount: z.number(),
  hasMore: z.boolean(),
})

export const notificationsListResponseSchema = z.object({
  notifications: z.array(notificationItemSchema),
  pagination: notificationsPaginationSchema,
})

export type NotificationsListResponse = z.infer<typeof notificationsListResponseSchema>

export const lastUserCheckedResponseSchema = z.object({
  lastUserChecked: z.string(),
})

export type LastUserCheckedResponse = z.infer<typeof lastUserCheckedResponseSchema>

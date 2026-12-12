import { client } from '@/lib/http/client'
import {
  lastUserCheckedResponseSchema,
  notificationsListResponseSchema,
  type LastUserCheckedResponse,
  type NotificationsListResponse,
} from './notifications.schemas'

export const NOTIFICATIONS_PAGE_SIZE = 20

export const fetchNotifications = async (
  siteId: string,
  page: number,
): Promise<NotificationsListResponse> => {
  const { data } = await client.get('/notifications', {
    params: {
      siteId,
      page,
      limit: NOTIFICATIONS_PAGE_SIZE,
    },
  })
  return notificationsListResponseSchema.parse(data)
}

export const fetchLastUserChecked = async (
  siteId: string,
): Promise<LastUserCheckedResponse> => {
  const { data } = await client.get('/notifications/last-user-checked', {
    params: { siteId },
  })
  return lastUserCheckedResponseSchema.parse(data)
}

export const markNotificationsAsChecked = async (
  siteId: string,
): Promise<LastUserCheckedResponse> => {
  const { data } = await client.post(
    '/notifications/last-user-checked',
    {},
    { params: { siteId } },
  )
  return lastUserCheckedResponseSchema.parse(data)
}

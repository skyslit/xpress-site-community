import { client } from '@/lib/http/client'
import {
  announcementsResponseSchema,
  type Announcements,
} from './announcements.schemas'

export const fetchAnnouncements = async (siteId: string): Promise<Announcements> => {
  const { data } = await client.get('/sites/v1/announcements', {
    params: { siteId },
  })
  return announcementsResponseSchema.parse(data).announcements
}

export const updateAnnouncements = async (
  siteId: string,
  announcements: Announcements,
): Promise<Announcements> => {
  const { data } = await client.put(
    '/sites/v1/announcements',
    { announcements },
    { params: { siteId } },
  )
  return announcementsResponseSchema.parse(data).announcements
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import {
  AnnouncementsError,
  normalizeAnnouncementsFromDb,
  type Announcements,
} from './schemas'

const COLLECTION = 'sites'

export async function getAnnouncements(siteId: string): Promise<Announcements> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'site.meta.announcements': 1 } },
    )

  if (!site) {
    throw new AnnouncementsError('Site not found', 404)
  }

  return normalizeAnnouncementsFromDb(site.site?.meta?.announcements)
}

export async function putAnnouncements(
  siteId: string,
  announcements: Announcements,
): Promise<Announcements> {
  const result = await getDb()
    .collection(COLLECTION)
    .updateOne(
      { _id: new ObjectId(siteId) },
      { $set: { 'site.meta.announcements': announcements } },
    )

  if (result.matchedCount === 0) {
    throw new AnnouncementsError('Site not found', 404)
  }

  return announcements
}

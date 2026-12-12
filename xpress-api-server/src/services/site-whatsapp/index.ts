import { ObjectId } from 'mongodb'
import { getDb } from '../../db'

const COLLECTION = 'sites'

export async function getWhatsAppNumber(siteId: string): Promise<string> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'site.meta.socialMediaUrls.whatsapp': 1 } },
    )

  const whatsapp = site?.site?.meta?.socialMediaUrls?.whatsapp
  return typeof whatsapp === 'string' ? whatsapp : ''
}

export async function putWhatsAppNumber(
  siteId: string,
  whatsapp: string,
): Promise<string> {
  const update: Record<string, unknown> = {
    'site.meta.socialMediaUrls.whatsapp': whatsapp,
  }

  if (!whatsapp) {
    update.whatsappWidgetEnabled = false
  }

  const result = await getDb()
    .collection(COLLECTION)
    .updateOne({ _id: new ObjectId(siteId) }, { $set: update })

  if (result.matchedCount === 0) {
    throw new Error('SITE_NOT_FOUND')
  }

  return whatsapp
}

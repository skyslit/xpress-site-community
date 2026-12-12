import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import {
  WhatsAppWidgetError,
  type PutWhatsAppWidgetBody,
  type WhatsAppWidget,
} from './schemas'

const COLLECTION = 'sites'

export async function getWhatsAppWidget(siteId: string): Promise<WhatsAppWidget> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      {
        projection: {
          whatsappWidgetEnabled: 1,
          'site.meta.socialMediaUrls.whatsapp': 1,
        },
      },
    )

  if (!site) {
    throw new WhatsAppWidgetError('Site not found', 404)
  }

  const whatsapp = site.site?.meta?.socialMediaUrls?.whatsapp

  return {
    enabled: site.whatsappWidgetEnabled === true,
    whatsapp: typeof whatsapp === 'string' ? whatsapp : '',
  }
}

export async function putWhatsAppWidget(
  siteId: string,
  body: PutWhatsAppWidgetBody,
): Promise<WhatsAppWidget> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      {
        projection: {
          'site.meta.socialMediaUrls.whatsapp': 1,
        },
      },
    )

  if (!site) {
    throw new WhatsAppWidgetError('Site not found', 404)
  }

  const stored = site.site?.meta?.socialMediaUrls?.whatsapp
  const currentWhatsApp = typeof stored === 'string' ? stored : ''
  const nextWhatsApp = body.whatsapp ?? currentWhatsApp

  if (body.enabled && !nextWhatsApp) {
    throw new WhatsAppWidgetError(
      'A WhatsApp number is required to enable the widget',
      400,
    )
  }

  const update: Record<string, unknown> = {
    whatsappWidgetEnabled: body.enabled,
  }

  if (body.whatsapp !== undefined) {
    update['site.meta.socialMediaUrls.whatsapp'] = body.whatsapp
  }

  await getDb()
    .collection(COLLECTION)
    .updateOne({ _id: new ObjectId(siteId) }, { $set: update })

  return {
    enabled: body.enabled,
    whatsapp: nextWhatsApp,
  }
}

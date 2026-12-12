import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { SocialLinksError, type SocialLinks } from './schemas'

const COLLECTION = 'sites'

const readString = (value: unknown): string =>
  typeof value === 'string' ? value : ''

function socialLinksFromDb(value: unknown): SocialLinks {
  const urls =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null

  return {
    facebook: readString(urls?.facebook),
    instagram: readString(urls?.instagram),
    twitter: readString(urls?.twitter),
    linkedin: readString(urls?.linkedin),
    youtube: readString(urls?.youtube),
    whatsapp: readString(urls?.whatsapp),
  }
}

export async function getSocialLinks(siteId: string): Promise<SocialLinks> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'site.meta.socialMediaUrls': 1 } },
    )

  if (!site) {
    throw new SocialLinksError('Site not found', 404)
  }

  return socialLinksFromDb(site.site?.meta?.socialMediaUrls)
}

export async function putSocialLinks(
  siteId: string,
  socialLinks: SocialLinks,
): Promise<SocialLinks> {
  const update: Record<string, unknown> = {
    'site.meta.socialMediaUrls': socialLinks,
  }

  if (!socialLinks.whatsapp) {
    update.whatsappWidgetEnabled = false
  }

  const result = await getDb()
    .collection(COLLECTION)
    .updateOne({ _id: new ObjectId(siteId) }, { $set: update })

  if (result.matchedCount === 0) {
    throw new SocialLinksError('Site not found', 404)
  }

  return socialLinks
}

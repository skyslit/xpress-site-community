import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import {
  BrandingError,
  DEFAULT_PRIMARY_COLOR,
  DEFAULT_PRIMARY_COLOR_NAME,
  normalizeHexColor,
  type Branding,
} from './schemas'

const COLLECTION = 'sites'

export async function getBranding(siteId: string): Promise<Branding> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      {
        projection: {
          'site.meta.primaryColor': 1,
          'site.meta.primaryColorName': 1,
        },
      },
    )

  if (!site) {
    throw new BrandingError('Site not found', 404)
  }

  const rawColor = site.site?.meta?.primaryColor
  const rawName = site.site?.meta?.primaryColorName
  const primaryColor =
    typeof rawColor === 'string' ? normalizeHexColor(rawColor) : null
  const primaryColorName = typeof rawName === 'string' ? rawName.trim() : ''

  return {
    primaryColor: primaryColor ?? DEFAULT_PRIMARY_COLOR,
    primaryColorName:
      primaryColorName || (primaryColor ? 'Custom' : DEFAULT_PRIMARY_COLOR_NAME),
  }
}

export async function putBranding(siteId: string, branding: Branding): Promise<Branding> {
  const result = await getDb()
    .collection(COLLECTION)
    .updateOne(
      { _id: new ObjectId(siteId) },
      {
        $set: {
          'site.meta.primaryColor': branding.primaryColor,
          'site.meta.primaryColorName': branding.primaryColorName,
        },
      },
    )

  if (result.matchedCount === 0) {
    throw new BrandingError('Site not found', 404)
  }

  return branding
}

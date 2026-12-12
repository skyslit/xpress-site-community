import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { BasicInfoError, type BasicInfo, type LogoSize } from './schemas'

const COLLECTION = 'sites'

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const readString = (value: unknown): string => (typeof value === 'string' ? value : '')

const parseLogoSize = (value: unknown): LogoSize => {
  if (value === 'small' || value === 'medium' || value === 'large') return value
  return 'medium'
}

export async function getBasicInfo(siteId: string): Promise<BasicInfo> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      {
        projection: {
          companyName: 1,
          'meta.country': 1,
          'meta.gstin': 1,
          'site.headers.contents.logo': 1,
        },
      },
    )

  if (!site) {
    throw new BasicInfoError('Site not found', 404)
  }

  const meta = asRecord(site.meta)
  const logo = asRecord(
    asRecord(asRecord(asRecord(site.site)?.headers)?.contents)?.logo,
  )

  return {
    businessName: readString(site.companyName),
    country: readString(meta?.country) || 'India',
    gstin: readString(meta?.gstin),
    logo: {
      imageId: readString(logo?.imageId),
      originalImageId: readString(logo?.originalImageId),
      size: parseLogoSize(logo?.size),
    },
  }
}

export async function putBasicInfo(siteId: string, basicInfo: BasicInfo): Promise<BasicInfo> {
  const result = await getDb()
    .collection(COLLECTION)
    .updateOne(
      { _id: new ObjectId(siteId) },
      {
        $set: {
          companyName: basicInfo.businessName,
          title: basicInfo.businessName,
          'meta.businessName': basicInfo.businessName,
          'meta.country': basicInfo.country,
          'meta.gstin': basicInfo.gstin,
          'site.meta.businessName': basicInfo.businessName,
          'site.headers.contents.logo': {
            imageId: basicInfo.logo.imageId,
            originalImageId: basicInfo.logo.originalImageId,
            size: basicInfo.logo.size,
          },
        },
      },
    )

  if (result.matchedCount === 0) {
    throw new BasicInfoError('Site not found', 404)
  }

  return basicInfo
}

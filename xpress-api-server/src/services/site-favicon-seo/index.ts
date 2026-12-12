import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { FaviconSeoError, type FaviconSeo } from './schemas'

const COLLECTION = 'sites'

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const readString = (value: unknown): string => (typeof value === 'string' ? value : '')

export async function getFaviconSeo(siteId: string): Promise<FaviconSeo> {
  const site = await getDb()
    .collection(COLLECTION)
    .findOne(
      { _id: new ObjectId(siteId) },
      {
        projection: {
          'site.meta.siteMeta': 1,
        },
      },
    )

  if (!site) {
    throw new FaviconSeoError('Site not found', 404)
  }

  const siteMeta = asRecord(asRecord(asRecord(site.site)?.meta)?.siteMeta)
  const favicon = asRecord(siteMeta?.favicon)

  return {
    metaTitle: readString(siteMeta?.metaTitle),
    metaDescription: readString(siteMeta?.metaDescription),
    llmsTxt: readString(siteMeta?.llmsTxt),
    favicon: {
      imageId: readString(favicon?.imageId),
      originalImageId: readString(favicon?.originalImageId),
    },
  }
}

export async function putFaviconSeo(siteId: string, faviconSeo: FaviconSeo): Promise<FaviconSeo> {
  const result = await getDb()
    .collection(COLLECTION)
    .updateOne(
      { _id: new ObjectId(siteId) },
      {
        $set: {
          'site.meta.siteMeta.metaTitle': faviconSeo.metaTitle,
          'site.meta.siteMeta.metaDescription': faviconSeo.metaDescription,
          'site.meta.siteMeta.llmsTxt': faviconSeo.llmsTxt,
          'site.meta.siteMeta.favicon': {
            imageId: faviconSeo.favicon.imageId,
            originalImageId: faviconSeo.favicon.originalImageId,
          },
        },
      },
    )

  if (result.matchedCount === 0) {
    throw new FaviconSeoError('Site not found', 404)
  }

  return faviconSeo
}

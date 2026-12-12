import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serializeAsset } from './get-digital-assets'
import { syncDigitalProductAvailability } from './digital-product-availability'
import { parseSaveDigitalAssetBody, serviceError } from './schemas'

const COLLECTION_NAME = 'productDigitalAssets'
const MAX_LINKS = 20

type DigitalLink = { label: string; url: string }

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function validateLinks(rawLinks: DigitalLink[]): string | null {
  if (rawLinks.length > MAX_LINKS) {
    return `at most ${MAX_LINKS} links are allowed`
  }

  for (const item of rawLinks) {
    const label = item.label.trim()
    const url = item.url.trim()
    if (!label || !url) {
      return 'each link requires a label and url'
    }
    if (!isValidHttpUrl(url)) {
      return 'each url must be a valid http or https URL'
    }
  }

  return null
}

export async function saveDigitalAssets(siteId: string, productId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const input = parseSaveDigitalAssetBody(body)
  const links = input.links.map((link) => ({
    label: link.label.trim(),
    url: link.url.trim(),
  }))

  const validationError = validateLinks(links)
  if (validationError) {
    throw serviceError(validationError, 400)
  }

  const db = getDb()
  const productFilter = { _id: new ObjectId(productId), siteId }
  const product =
    (await db.collection('products').findOne(productFilter)) ||
    (await db.collection('unpublishedProducts').findOne(productFilter))

  if (!product) {
    throw serviceError('Product not found', 404)
  }
  if (product.isDigital !== true) {
    throw serviceError('Digital assets can only be saved for digital products', 400)
  }

  const now = moment().utc().toDate()
  const assetDoc = await db.collection(COLLECTION_NAME).findOneAndUpdate(
    { siteId, productId },
    {
      $set: {
        links,
        updatedAt: now,
      },
      $setOnInsert: {
        siteId,
        productId,
        createdAt: now,
      },
    },
    { upsert: true, returnDocument: 'after' },
  )

  await syncDigitalProductAvailability(siteId, productId)

  return {
    success: true as const,
    asset: serializeAsset(assetDoc as Record<string, unknown>),
  }
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serviceError } from './schemas'

const COLLECTION_NAME = 'productDigitalAssets'

export function serializeAsset(asset: Record<string, unknown>) {
  return {
    _id: String(asset._id),
    siteId: asset.siteId,
    productId: asset.productId,
    links: asset.links ?? [],
    createdAt: asset.createdAt,
    updatedAt: asset.updatedAt,
  }
}

export async function getDigitalAssets(siteId: string, productId: string) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const doc = await getDb()
    .collection(COLLECTION_NAME)
    .findOne({ siteId, productId }) as Record<string, unknown> | null

  return {
    assets: doc ? [serializeAsset(doc)] : [],
  }
}

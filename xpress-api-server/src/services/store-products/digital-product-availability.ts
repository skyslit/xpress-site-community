import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../db'

const ASSETS_COLLECTION = 'productDigitalAssets'

type ProductAvailabilityDoc = {
  isDigital?: boolean
}

type DigitalAssetDoc = {
  links?: unknown
}

function hasLinks(asset: DigitalAssetDoc): boolean {
  return Array.isArray(asset.links) && asset.links.length > 0
}

export async function syncDigitalProductAvailability(siteId: string, productId: string) {
  if (!siteId || !productId || !ObjectId.isValid(productId)) return

  const db = getDb()
  const asset = await db.collection<DigitalAssetDoc>(ASSETS_COLLECTION).findOne({
    siteId,
    productId: String(productId),
  })

  const filter = { _id: new ObjectId(productId), siteId }
  const productsCollection = db.collection<ProductAvailabilityDoc>('products')
  const unpublishedCollection = db.collection<ProductAvailabilityDoc>('unpublishedProducts')

  let collection = productsCollection
  let product = await productsCollection.findOne(filter)
  if (!product) {
    product = await unpublishedCollection.findOne(filter)
    collection = unpublishedCollection
  }
  if (!product || product.isDigital !== true) return

  await collection.updateOne(filter, {
    $set: {
      inStock: hasLinks(asset ?? {}),
      productOptions: [],
      hasProductOptions: false,
      updatedAt: moment().utc().toDate(),
    },
  })
}

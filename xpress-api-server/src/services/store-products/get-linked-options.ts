import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { serviceError } from './schemas'
import {
  productVarientsFilter,
  LINKED_OPTIONS_COLLECTION,
} from './linked-options/shared'

export async function getLinkedOptions(
  siteId: string,
  productId: string,
  linkedOptionsCollectionId?: string,
) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const db = getDb()
  const linkedOptionsCollection = db.collection(LINKED_OPTIONS_COLLECTION)

  let doc: Record<string, unknown> | null = null

  if (linkedOptionsCollectionId) {
    if (!ObjectId.isValid(linkedOptionsCollectionId)) {
      throw serviceError('Invalid linkedOptionsCollectionId', 400)
    }
    doc = (await linkedOptionsCollection.findOne({
      _id: new ObjectId(linkedOptionsCollectionId),
      siteId,
    })) as Record<string, unknown> | null
  }

  if (!doc && productId) {
    doc = (await linkedOptionsCollection.findOne(
      productVarientsFilter(siteId, productId),
    )) as Record<string, unknown> | null
  }

  if (doc && Array.isArray(doc.mappings)) {
    const mappings = doc.mappings as { productId?: string | null }[]
    const ids = mappings
      .map((m) => m.productId)
      .filter(Boolean)
      .map((id) => new ObjectId(String(id)))

    const products = ids.length
      ? await db
          .collection('products')
          .find({ _id: { $in: ids }, siteId }, { projection: { price: 1 } })
          .toArray()
      : []
    const priceById = new Map(products.map((p) => [String(p._id), p.price]))

    doc = {
      ...doc,
      mappings: mappings.map((m) => ({
        ...m,
        price: m.productId ? priceById.get(String(m.productId)) ?? null : null,
      })),
    }
  }

  const productVariantId = doc?._id ? String(doc._id) : null

  return {
    document: doc ?? null,
    productVariantId,
  }
}

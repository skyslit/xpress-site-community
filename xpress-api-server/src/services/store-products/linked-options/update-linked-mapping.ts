import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import {
  LINKED_OPTIONS_COLLECTION,
  findStoreProduct,
  matchKey,
} from './shared'

export async function updateLinkedMapping(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = body as {
    linkedOptionsCollectionId?: string
    match?: Record<string, string>
    productId?: string | null
  }

  if (!input.linkedOptionsCollectionId) {
    throw serviceError('productId, siteId and linkedOptionsCollectionId are required', 400)
  }

  if (!ObjectId.isValid(input.linkedOptionsCollectionId)) {
    throw serviceError('Invalid linkedOptionsCollectionId', 400)
  }

  const matchObj =
    input.match && typeof input.match === 'object' && !Array.isArray(input.match)
      ? input.match
      : {}
  const targetKey = matchKey(matchObj)
  const linkedProductId = input.productId

  const db = getDb()
  const linkedOptionsCollection = db.collection(LINKED_OPTIONS_COLLECTION)
  const docId = new ObjectId(input.linkedOptionsCollectionId)

  const doc = await linkedOptionsCollection.findOne({ _id: docId, siteId })

  if (!doc) {
    throw serviceError('Linked options document not found', 404)
  }

  const mappings = Array.isArray(doc.mappings) ? doc.mappings : []

  let slugToSet = ''
  let productTitleToSet = ''
  let productImageIdToSet = ''

  if (linkedProductId != null && linkedProductId !== '') {
    if (!ObjectId.isValid(linkedProductId)) {
      throw serviceError('Invalid linked productId', 400)
    }

    const alreadyInThisGroup = mappings.some((mapping: Record<string, unknown>) => {
      if (mapping.productId !== linkedProductId) return false
      const mappingMatch =
        mapping?.match && typeof mapping.match === 'object'
          ? (mapping.match as Record<string, string>)
          : {}
      return matchKey(mappingMatch) !== targetKey
    })

    if (alreadyInThisGroup) {
      throw serviceError('Product is already linked to another combination', 400)
    }

    const alreadyInOtherVariantGroup = await linkedOptionsCollection.findOne({
      _id: { $ne: docId },
      siteId,
      'mappings.productId': linkedProductId,
    })

    if (alreadyInOtherVariantGroup) {
      throw serviceError('Product is already attached to another variant group', 400)
    }

    const linkedProduct = await findStoreProduct(db, siteId, linkedProductId)

    if (!linkedProduct) {
      throw serviceError('Linked product not found', 404)
    }

    slugToSet = typeof linkedProduct.slug === 'string' ? linkedProduct.slug : ''
    productTitleToSet = typeof linkedProduct.name === 'string' ? linkedProduct.name : ''
    const images = linkedProduct.images
    if (Array.isArray(images) && images.length > 0 && images[0] != null) {
      productImageIdToSet = String(images[0])
    }
  }

  const updatedMappings = mappings.map((mapping: Record<string, unknown>) => {
    const mappingMatch =
      mapping?.match && typeof mapping.match === 'object'
        ? (mapping.match as Record<string, string>)
        : {}
    if (matchKey(mappingMatch) !== targetKey) return mapping

    return {
      ...mapping,
      productId:
        linkedProductId != null && linkedProductId !== '' ? linkedProductId : null,
      slug: linkedProductId != null && linkedProductId !== '' ? slugToSet : '',
      productTitle:
        linkedProductId != null && linkedProductId !== '' ? productTitleToSet : '',
      productImageId:
        linkedProductId != null && linkedProductId !== '' ? productImageIdToSet : '',
    }
  })

  const now = moment().utc().toDate()
  await linkedOptionsCollection.updateOne(
    { _id: docId },
    { $set: { mappings: updatedMappings, updatedAt: now } },
  )

  const updated = await linkedOptionsCollection.findOne({ _id: docId })

  return {
    success: true as const,
    document: updated ?? null,
  }
}

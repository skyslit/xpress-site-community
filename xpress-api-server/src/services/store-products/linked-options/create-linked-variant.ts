import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import { LINKED_OPTIONS_COLLECTION, isDuplicateVariantAxisLabel, type LinkedOption } from './shared'

export async function createLinkedVariant(siteId: string, productId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }
  if (!ObjectId.isValid(productId)) {
    throw serviceError('Invalid productId format', 400)
  }

  const input = body as {
    variantName?: string
    linkedOptionsCollectionId?: string
  }

  const name = (input.variantName != null ? String(input.variantName).trim() : '') || 'Variant'
  const optionId = new ObjectId().toString()
  const newOption = { optionId, label: name, showImageAndPrice: true, items: [] }

  const db = getDb()
  const linkedOptionsCollection = db.collection(LINKED_OPTIONS_COLLECTION)
  const now = moment().utc().toDate()

  if (!input.linkedOptionsCollectionId) {
    const inserted = await linkedOptionsCollection.insertOne({
      siteId,
      productId,
      options: [newOption],
      mappings: [],
      createdAt: now,
      updatedAt: now,
    })
    const document = await linkedOptionsCollection.findOne({ _id: inserted.insertedId })
    return {
      success: true as const,
      document: document ?? null,
    }
  }

  if (!ObjectId.isValid(input.linkedOptionsCollectionId)) {
    throw serviceError('Invalid linkedOptionsCollectionId', 400)
  }

  const docId = new ObjectId(input.linkedOptionsCollectionId)
  const existing = await linkedOptionsCollection.findOne({ _id: docId, siteId })

  if (!existing) {
    throw serviceError('Linked options document not found', 404)
  }

  const existingOptions: LinkedOption[] = Array.isArray(existing.options) ? existing.options : []
  if (isDuplicateVariantAxisLabel(name, existingOptions)) {
    throw serviceError(
      `A variant named "${name}" already exists. Please use a different label.`,
      409,
    )
  }

  const existingMappings = Array.isArray(existing.mappings) ? existing.mappings : []
  const hasAnyAttached = existingMappings.some(
    (mapping: { productId?: string | null }) =>
      mapping?.productId != null && mapping?.productId !== '',
  )
  const mappingsToSet = hasAnyAttached
    ? existingMappings.map((mapping: Record<string, unknown>) => ({
        ...mapping,
        productId: null,
        slug: '',
        productTitle: '',
        productImageId: '',
      }))
    : existingMappings

  await linkedOptionsCollection.updateOne(
    { _id: docId },
    {
      $push: { options: newOption },
      $set: { mappings: mappingsToSet, updatedAt: now },
    } as Record<string, unknown>,
  )

  const updated = await linkedOptionsCollection.findOne({ _id: docId })

  return {
    success: true as const,
    document: updated ?? null,
  }
}

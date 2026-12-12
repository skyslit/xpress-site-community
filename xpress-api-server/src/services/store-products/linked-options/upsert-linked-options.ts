import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import {
  LINKED_OPTIONS_COLLECTION,
  productVarientsFilter,
} from './shared'

export async function upsertLinkedOptions(
  siteId: string,
  productId: string,
  body: unknown,
) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = body as {
    options?: unknown
    linkedOptionsCollectionId?: string
  }

  if (!Array.isArray(input.options)) {
    throw serviceError('options must be an array', 400)
  }

  const options = input.options
  const linkedOptionsCollectionId = input.linkedOptionsCollectionId

  const db = getDb()
  const linkedOptionsCollection = db.collection(LINKED_OPTIONS_COLLECTION)
  const now = moment().utc().toDate()

  let doc: Record<string, unknown> | null = null

  if (linkedOptionsCollectionId) {
    if (!ObjectId.isValid(linkedOptionsCollectionId)) {
      throw serviceError('Invalid linkedOptionsCollectionId', 400)
    }
    doc = await linkedOptionsCollection.findOne({
      _id: new ObjectId(linkedOptionsCollectionId),
      siteId,
    }) as Record<string, unknown> | null

    if (!doc) {
      throw serviceError('Linked options document not found', 404)
    }
  }

  if (!doc && productId) {
    doc = await linkedOptionsCollection.findOne(
      productVarientsFilter(siteId, productId),
    ) as Record<string, unknown> | null
  }

  if (doc) {
    await linkedOptionsCollection.updateOne(
      { _id: doc._id },
      { $set: { options, updatedAt: now } },
    )
  } else {
    const result = await linkedOptionsCollection.insertOne({
      siteId,
      options,
      mappings: [],
      createdAt: now,
      updatedAt: now,
    })
    doc = await linkedOptionsCollection.findOne({ _id: result.insertedId }) as Record<
      string,
      unknown
    > | null
  }

  return {
    success: true as const,
    document: doc ?? null,
  }
}

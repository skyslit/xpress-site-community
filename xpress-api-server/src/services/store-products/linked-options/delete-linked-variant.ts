import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import {
  findOptionIndex,
  LINKED_OPTIONS_COLLECTION,
  type LinkedOption,
  regenerateMappings,
} from './shared'

export async function deleteLinkedVariant(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = body as {
    linkedOptionsCollectionId?: string
    optionId?: string
  }

  if (!input.linkedOptionsCollectionId) {
    throw serviceError('siteId and linkedOptionsCollectionId are required', 400)
  }

  const optionIdStr = input.optionId != null ? String(input.optionId).trim() : ''
  if (!optionIdStr) {
    throw serviceError('optionId is required', 400)
  }

  if (!ObjectId.isValid(input.linkedOptionsCollectionId)) {
    throw serviceError('Invalid linkedOptionsCollectionId', 400)
  }

  const db = getDb()
  const linkedOptionsCollection = db.collection(LINKED_OPTIONS_COLLECTION)
  const docId = new ObjectId(input.linkedOptionsCollectionId)

  const doc = await linkedOptionsCollection.findOne({ _id: docId, siteId })

  if (!doc) {
    throw serviceError('Linked options document not found', 404)
  }

  const options: LinkedOption[] = Array.isArray(doc.options) ? doc.options : []
  const optionIndex = findOptionIndex(options, optionIdStr)

  if (optionIndex === -1) {
    throw serviceError(`Option with id "${optionIdStr}" not found`, 404)
  }

  const remainingOptions = options.filter((_, index) => index !== optionIndex)
  const mappings = regenerateMappings(remainingOptions, [])
  const now = moment().utc().toDate()

  await linkedOptionsCollection.updateOne(
    { _id: docId },
    { $set: { options: remainingOptions, mappings, updatedAt: now } },
  )

  const updated = await linkedOptionsCollection.findOne({ _id: docId })

  return {
    success: true as const,
    document: updated ?? null,
  }
}

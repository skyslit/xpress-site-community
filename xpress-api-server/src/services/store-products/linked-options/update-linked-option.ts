import moment from 'moment'
import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import {
  findOptionIndex,
  isDuplicateVariantAxisLabel,
  LINKED_OPTIONS_COLLECTION,
  type LinkedOption,
  regenerateMappings,
} from './shared'

export async function updateLinkedOption(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = body as {
    linkedOptionsCollectionId?: string
    optionId?: string
    newOption?: {
      label?: string
      items?: Array<{ name?: string }>
      showImageAndPrice?: boolean
    }
  }

  if (!input.linkedOptionsCollectionId) {
    throw serviceError('productId, siteId and linkedOptionsCollectionId are required', 400)
  }

  const optionIdStr = input.optionId != null ? String(input.optionId).trim() : ''
  if (!optionIdStr) {
    throw serviceError('optionId is required', 400)
  }

  if (!input.newOption || typeof input.newOption !== 'object') {
    throw serviceError('newOption (object with label and items) is required', 400)
  }

  if (!ObjectId.isValid(input.linkedOptionsCollectionId)) {
    throw serviceError('Invalid linkedOptionsCollectionId', 400)
  }

  const items = Array.isArray(input.newOption.items)
    ? input.newOption.items.map((item) => ({
        name: (item?.name != null ? String(item.name).trim() : '') || 'Item',
      }))
    : []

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

  const existingOpt = options[optionIndex]
  const labelVal =
    (input.newOption.label != null ? String(input.newOption.label).trim() : '') ||
    (existingOpt.label ?? '').trim() ||
    'Untitled'

  if (isDuplicateVariantAxisLabel(labelVal, options, existingOpt.optionId)) {
    throw serviceError(
      `A variant named "${labelVal}" already exists. Please use a different label.`,
      409,
    )
  }

  const existingOptionId = existingOpt.optionId
  const showImageAndPrice = input.newOption.showImageAndPrice ?? true

  const updatedOptions = options.map((option, index) =>
    index === optionIndex
      ? {
          ...option,
          ...(existingOptionId ? { optionId: existingOptionId } : {}),
          label: labelVal,
          showImageAndPrice,
          items,
        }
      : option,
  )

  const mappings = regenerateMappings(
    updatedOptions,
    Array.isArray(doc.mappings) ? doc.mappings : [],
  )
  const now = moment().utc().toDate()

  await linkedOptionsCollection.updateOne(
    { _id: docId },
    { $set: { options: updatedOptions, mappings, updatedAt: now } },
  )

  const updated = await linkedOptionsCollection.findOne({ _id: docId })

  return {
    success: true as const,
    document: updated ?? null,
  }
}

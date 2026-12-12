import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import { LINKED_OPTIONS_COLLECTION } from './shared'

export async function deleteLinkedOptionsDocument(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = body as { linkedOptionsCollectionId?: string }

  if (!input.linkedOptionsCollectionId) {
    throw serviceError('siteId and linkedOptionsCollectionId are required', 400)
  }

  if (!ObjectId.isValid(input.linkedOptionsCollectionId)) {
    throw serviceError('Invalid linkedOptionsCollectionId', 400)
  }

  const db = getDb()
  const result = await db.collection(LINKED_OPTIONS_COLLECTION).deleteOne({
    _id: new ObjectId(input.linkedOptionsCollectionId),
    siteId,
  })

  if (result.deletedCount === 0) {
    throw serviceError('Linked options document not found', 404)
  }

  return { success: true as const }
}

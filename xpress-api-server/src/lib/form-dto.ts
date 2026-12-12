import type { ObjectId } from 'mongodb'

export function toFormDto(doc: {
  _id: ObjectId
  title?: unknown
  description?: unknown
  schemaPayload?: unknown
  createdAt?: unknown
  updatedAt?: unknown
  archived?: unknown
}) {
  return {
    id: doc._id.toString(),
    title: doc.title,
    description: doc.description,
    fields: doc.schemaPayload || [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    archived: doc.archived || false,
  }
}

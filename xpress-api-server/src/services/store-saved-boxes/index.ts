import { getDb } from '../../db'

const COLLECTION = 'saved_boxes'

export async function listSavedBoxes(siteId: string) {
  const items = await getDb()
    .collection(COLLECTION)
    .find({ siteId })
    .sort({ createdAt: -1 })
    .toArray()

  return {
    items: items.map((item) => ({
      _id: String(item._id),
      siteId: item.siteId,
      name: item.name,
      lengthCm: item.lengthCm,
      breadthCm: item.breadthCm,
      heightCm: item.heightCm,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    })),
  }
}

export async function saveSavedBox(
  siteId: string,
  input: { name?: string; lengthCm: number; breadthCm: number; heightCm: number },
) {
  const name = input.name?.trim() ?? ''
  const now = new Date()

  const doc = {
    siteId,
    ...(name ? { name } : {}),
    lengthCm: input.lengthCm,
    breadthCm: input.breadthCm,
    heightCm: input.heightCm,
    createdAt: now,
    updatedAt: now,
  }

  const result = await getDb().collection(COLLECTION).insertOne(doc)

  return {
    item: {
      _id: String(result.insertedId),
      ...doc,
    },
  }
}

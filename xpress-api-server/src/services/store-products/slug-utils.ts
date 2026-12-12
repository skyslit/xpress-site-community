import { ObjectId } from 'mongodb'
import { kebabCase } from 'case-anything'
import { getDb } from '../../db'

export async function uniqueSlugForName(
  siteId: string,
  name: string,
  options: { excludeProductId?: string; collectionName?: string } = {},
): Promise<string> {
  const { excludeProductId, collectionName = 'products' } = options
  const coll = getDb().collection(collectionName)

  let baseSlug = kebabCase(name.trim())
  if (!baseSlug || !/^[a-z0-9-]+$/.test(baseSlug)) {
    baseSlug = `product-${siteId}`
  }

  let slug = baseSlug
  let counter = 1
  const excludeId = excludeProductId ? new ObjectId(excludeProductId) : null

  while (true) {
    const query: Record<string, unknown> = { siteId, slug }
    if (excludeId) {
      query._id = { $ne: excludeId }
    }
    const existing = await coll.findOne(query)
    if (!existing) return slug
    slug = `${baseSlug}-${counter}`
    counter++
  }
}

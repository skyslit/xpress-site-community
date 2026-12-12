import { ObjectId } from 'mongodb'
import { kebabCase } from 'case-anything'
import moment from 'moment'
import { getDb } from '../../db'
import {
  parseCreateCollectionBody,
  parseUpdateCollectionBody,
  serviceError,
  type CreateCollectionBody,
  type UpdateCollectionBody,
} from './schemas'

const COLLECTIONS = 'collections'
const COLLECTION_PRODUCTS = 'collectionProducts'
const PRODUCTS = 'products'
const SITES = 'sites'

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function uniqueSlugForTitle(siteId: string, title: string): Promise<string> {
  const coll = getDb().collection(COLLECTIONS)
  let baseSlug = kebabCase(title.trim())
  if (!baseSlug || !/^[a-z0-9-]+$/.test(baseSlug)) {
    baseSlug = `collection-${siteId}`
  }
  let slug = baseSlug
  let counter = 1
  while (await coll.findOne({ siteId, slug })) {
    slug = `${baseSlug}-${counter}`
    counter++
  }
  return slug
}

export async function listCollections(
  siteId: string,
  page: number,
  limit: number,
  search?: string,
) {
  const filter: Record<string, unknown> = { siteId }
  const q = search?.trim()
  if (q) {
    const regex = { $regex: escapeRegex(q), $options: 'i' }
    filter.$or = [{ title: regex }, { subtitle: regex }]
  }

  const skip = (page - 1) * limit
  const coll = getDb().collection(COLLECTIONS)

  const [totalCount, docs] = await Promise.all([
    coll.countDocuments(filter),
    coll.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit) || 1)

  return {
    collections: docs,
    pagination: {
      currentPage: page,
      totalPages: totalCount === 0 ? 0 : totalPages,
      totalCount,
      hasNextPage: page < (totalCount === 0 ? 0 : totalPages),
      hasPrevPage: page > 1 && totalCount > 0,
    },
  }
}

export async function getCollection(siteId: string, collectionId: string) {
  const doc = await getDb()
    .collection(COLLECTIONS)
    .findOne({ siteId, _id: new ObjectId(collectionId) })

  if (!doc) throw serviceError('Collection not found', 404)
  return doc
}

export async function createCollection(siteId: string, body: unknown) {
  const input: CreateCollectionBody = parseCreateCollectionBody(body)
  const title = input.title.trim()
  const coll = getDb().collection(COLLECTIONS)

  if (await coll.findOne({ siteId, title })) {
    throw serviceError('Collection with this title already exists', 409)
  }

  const now = moment().utc().toDate()
  const slug = await uniqueSlugForTitle(siteId, title)
  const doc = {
    siteId,
    title,
    subtitle: input.subtitle?.trim() || '',
    bannerImage: input.bannerImage ?? '',
    isFeatured: input.isFeatured ?? false,
    featureSortIndex: input.featureSortIndex ?? 0,
    slug,
    productCount: 0,
    createdAt: now,
    updatedAt: now,
  }

  const { insertedId } = await coll.insertOne(doc)
  return { ...doc, _id: insertedId }
}

export async function updateCollection(siteId: string, collectionId: string, body: unknown) {
  const input: UpdateCollectionBody = parseUpdateCollectionBody(body)
  const coll = getDb().collection(COLLECTIONS)
  const oid = new ObjectId(collectionId)

  const existing = await coll.findOne({ _id: oid, siteId })
  if (!existing) throw serviceError('Collection not found', 404)

  const $set: Record<string, unknown> = {
    updatedAt: moment().utc().toDate(),
  }

  if (input.title !== undefined) {
    const title = input.title.trim()
    if (!title) throw serviceError('title is required', 400)
    if (title !== existing.title) {
      const clash = await coll.findOne({ siteId, title, _id: { $ne: oid } })
      if (clash) throw serviceError('Collection with this title already exists', 409)
    }
    $set.title = title
  }
  if (input.subtitle !== undefined) $set.subtitle = input.subtitle.trim()
  if (input.bannerImage !== undefined) $set.bannerImage = input.bannerImage ?? ''
  if (input.isFeatured !== undefined) $set.isFeatured = input.isFeatured
  if (input.featureSortIndex !== undefined) $set.featureSortIndex = input.featureSortIndex

  await coll.updateOne({ _id: oid, siteId }, { $set })
  const updated = await coll.findOne({ _id: oid, siteId })
  if (!updated) throw serviceError('Collection not found', 404)
  return updated
}

export async function deleteCollection(siteId: string, collectionId: string) {
  const oid = new ObjectId(collectionId)
  const coll = getDb().collection(COLLECTIONS)

  const existing = await coll.findOne({ _id: oid, siteId })
  if (!existing) throw serviceError('Collection not found', 404)

  await getDb().collection(COLLECTION_PRODUCTS).deleteMany({ siteId, collectionId })
  const result = await coll.deleteOne({ _id: oid, siteId })
  if (result.deletedCount === 0) throw serviceError('Collection not found', 404)

  await getDb()
    .collection(SITES)
    .updateOne({ _id: new ObjectId(siteId) }, { $set: { updatedAt: moment().utc().toDate() } })
}

export async function listCollectionProducts(
  siteId: string,
  collectionId: string,
  page: number,
  limit: number,
  search?: string,
) {
  const collection = await getDb()
    .collection(COLLECTIONS)
    .findOne({ siteId, _id: new ObjectId(collectionId) })
  if (!collection) throw serviceError('Collection not found', 404)

  const relations = await getDb()
    .collection(COLLECTION_PRODUCTS)
    .find({ siteId, collectionId })
    .toArray()

  const productIds = relations
    .map((r) => r.productId)
    .filter((id): id is string => typeof id === 'string' && ObjectId.isValid(id))
    .map((id) => new ObjectId(id))

  if (productIds.length === 0) {
    return {
      products: [],
      pagination: {
        currentPage: page,
        totalPages: 0,
        totalCount: 0,
        hasNextPage: false,
        hasPrevPage: false,
      },
    }
  }

  const filter: Record<string, unknown> = {
    siteId,
    _id: { $in: productIds },
  }
  const q = search?.trim()
  if (q) {
    const regex = { $regex: escapeRegex(q), $options: 'i' }
    filter.$or = [{ name: regex }, { description: regex }, { brand: regex }]
  }

  const skip = (page - 1) * limit
  const productsColl = getDb().collection(PRODUCTS)
  const [totalCount, docs] = await Promise.all([
    productsColl.countDocuments(filter),
    productsColl.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit) || 1)

  return {
    products: docs,
    pagination: {
      currentPage: page,
      totalPages: totalCount === 0 ? 0 : totalPages,
      totalCount,
      hasNextPage: page < (totalCount === 0 ? 0 : totalPages),
      hasPrevPage: page > 1 && totalCount > 0,
    },
  }
}

export async function addProductToCollection(
  siteId: string,
  collectionId: string,
  productId: string,
) {
  if (!ObjectId.isValid(productId)) throw serviceError('Invalid product id', 400)

  const collection = await getDb()
    .collection(COLLECTIONS)
    .findOne({ siteId, _id: new ObjectId(collectionId) })
  if (!collection) throw serviceError('Collection not found', 404)

  const product = await getDb()
    .collection(PRODUCTS)
    .findOne({ siteId, _id: new ObjectId(productId) })
  if (!product) throw serviceError('Product not found', 404)

  const relations = getDb().collection(COLLECTION_PRODUCTS)
  const existing = await relations.findOne({ siteId, collectionId, productId })
  if (existing) throw serviceError('Product is already in this collection', 409)

  const now = moment().utc().toDate()
  const { insertedId } = await relations.insertOne({
    siteId,
    collectionId,
    productId,
    createdAt: now,
    updatedAt: now,
  })

  await getDb()
    .collection(COLLECTIONS)
    .updateOne({ _id: new ObjectId(collectionId), siteId }, { $inc: { productCount: 1 } })

  return { success: true as const, relationId: String(insertedId) }
}

export async function removeProductFromCollection(
  siteId: string,
  collectionId: string,
  productId: string,
) {
  const result = await getDb().collection(COLLECTION_PRODUCTS).deleteOne({
    siteId,
    collectionId,
    productId,
  })

  if (result.deletedCount === 0) {
    throw serviceError('Product not found in collection', 404)
  }

  await getDb()
    .collection(COLLECTIONS)
    .updateOne({ _id: new ObjectId(collectionId), siteId }, { $inc: { productCount: -1 } })
}

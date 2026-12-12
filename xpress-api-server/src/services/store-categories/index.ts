import { ObjectId } from 'mongodb'
import { kebabCase } from 'case-anything'
import moment from 'moment'
import { getDb } from '../../db'
import {
  parseCreateCategoryBody,
  parseUpdateCategoryBody,
  serviceError,
  type CreateCategoryBody,
  type UpdateCategoryBody,
} from './schemas'
import { removeSiteLinks } from '../../lib/remove-site-links'

const CATEGORIES = 'categories'
const CATEGORY_PRODUCTS = 'categoryProducts'
const PRODUCTS = 'products'

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

async function uniqueSlugForTitle(siteId: string, title: string): Promise<string> {
  const coll = getDb().collection(CATEGORIES)
  let baseSlug = kebabCase(title.trim())
  if (!baseSlug || !/^[a-z0-9-]+$/.test(baseSlug)) {
    baseSlug = `category-${siteId}`
  }
  let slug = baseSlug
  let counter = 1
  while (await coll.findOne({ siteId, slug })) {
    slug = `${baseSlug}-${counter}`
    counter++
  }
  return slug
}

export async function listCategories(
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
  const coll = getDb().collection(CATEGORIES)

  const [totalCount, docs] = await Promise.all([
    coll.countDocuments(filter),
    coll.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit) || 1)

  return {
    categories: docs,
    pagination: {
      currentPage: page,
      totalPages: totalCount === 0 ? 0 : totalPages,
      totalCount,
      hasNextPage: page < (totalCount === 0 ? 0 : totalPages),
      hasPrevPage: page > 1 && totalCount > 0,
    },
  }
}

export async function getCategory(siteId: string, categoryId: string) {
  const doc = await getDb()
    .collection(CATEGORIES)
    .findOne({ siteId, _id: new ObjectId(categoryId) })

  if (!doc) throw serviceError('Category not found', 404)
  return doc
}

export async function createCategory(siteId: string, body: unknown) {
  const input: CreateCategoryBody = parseCreateCategoryBody(body)
  const title = input.title.trim()
  const coll = getDb().collection(CATEGORIES)

  if (await coll.findOne({ siteId, title })) {
    throw serviceError('Category with this title already exists', 409)
  }

  const now = moment().utc().toDate()
  const slug = await uniqueSlugForTitle(siteId, title)
  const doc = {
    siteId,
    title,
    subtitle: input.subtitle?.trim() || '',
    bannerImage: input.bannerImage ?? '',
    isFeatured: input.isFeatured ?? true,
    featureSortIndex: input.featureSortIndex ?? 0,
    slug,
    productCount: 0,
    createdAt: now,
    updatedAt: now,
  }

  const { insertedId } = await coll.insertOne(doc)
  return { ...doc, _id: insertedId }
}

export async function updateCategory(siteId: string, categoryId: string, body: unknown) {
  const input: UpdateCategoryBody = parseUpdateCategoryBody(body)
  const coll = getDb().collection(CATEGORIES)
  const oid = new ObjectId(categoryId)

  const existing = await coll.findOne({ _id: oid, siteId })
  if (!existing) throw serviceError('Category not found', 404)

  const $set: Record<string, unknown> = {
    updatedAt: moment().utc().toDate(),
  }

  if (input.title !== undefined) {
    const title = input.title.trim()
    if (!title) throw serviceError('title is required', 400)
    if (title !== existing.title) {
      const clash = await coll.findOne({ siteId, title, _id: { $ne: oid } })
      if (clash) throw serviceError('Category with this title already exists', 409)
    }
    $set.title = title
  }
  if (input.subtitle !== undefined) $set.subtitle = input.subtitle.trim()
  if (input.bannerImage !== undefined) $set.bannerImage = input.bannerImage ?? ''
  if (input.isFeatured !== undefined) $set.isFeatured = input.isFeatured
  if (input.featureSortIndex !== undefined) $set.featureSortIndex = input.featureSortIndex

  await coll.updateOne({ _id: oid, siteId }, { $set })
  const updated = await coll.findOne({ _id: oid, siteId })
  if (!updated) throw serviceError('Category not found', 404)
  return updated
}

export async function deleteCategory(siteId: string, categoryId: string) {
  const oid = new ObjectId(categoryId)
  const coll = getDb().collection(CATEGORIES)
  const categoryIdStr = String(categoryId)

  const existing = await coll.findOne({ _id: oid, siteId })
  if (!existing) throw serviceError('Category not found', 404)

  const now = moment().utc().toDate()

  await getDb().collection(CATEGORY_PRODUCTS).deleteMany({ siteId, categoryId: categoryIdStr })

  await getDb().collection(PRODUCTS).updateMany(
    { siteId, 'linkedCategories.categoryId': categoryIdStr },
    {
      $pull: { linkedCategories: { categoryId: categoryIdStr } } as any,
      $set: { updatedAt: now },
    },
  )

  await coll.deleteOne({ _id: oid, siteId })

  await removeSiteLinks(getDb(), siteId, { categoryId: categoryIdStr }, now)
}

export async function listCategoryProducts(
  siteId: string,
  categoryId: string,
  page: number,
  limit: number,
  search?: string,
) {
  const category = await getDb()
    .collection(CATEGORIES)
    .findOne({ siteId, _id: new ObjectId(categoryId) })
  if (!category) throw serviceError('Category not found', 404)

  const categoryIdStr = String(categoryId)
  const relations = await getDb()
    .collection(CATEGORY_PRODUCTS)
    .find({ siteId, categoryId: categoryIdStr })
    .project({ productId: 1 })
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
  const [totalCount, products] = await Promise.all([
    productsColl.countDocuments(filter),
    productsColl.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit) || 1)

  return {
    products,
    pagination: {
      currentPage: page,
      totalPages: totalCount === 0 ? 0 : totalPages,
      totalCount,
      hasNextPage: page < (totalCount === 0 ? 0 : totalPages),
      hasPrevPage: page > 1 && totalCount > 0,
    },
  }
}

export async function addProductToCategory(
  siteId: string,
  categoryId: string,
  productId: string,
) {
  if (!ObjectId.isValid(productId)) throw serviceError('Invalid product id', 400)

  const categoryIdStr = String(categoryId)
  const category = await getDb()
    .collection(CATEGORIES)
    .findOne({ siteId, _id: new ObjectId(categoryId) })
  if (!category) throw serviceError('Category not found', 404)

  const product = await getDb()
    .collection(PRODUCTS)
    .findOne({ siteId, _id: new ObjectId(productId) })
  if (!product) throw serviceError('Product not found', 404)

  const relations = getDb().collection(CATEGORY_PRODUCTS)
  const existing = await relations.findOne({ siteId, categoryId: categoryIdStr, productId })
  if (existing) throw serviceError('Product is already in this category', 409)

  const now = moment().utc().toDate()
  const { insertedId } = await relations.insertOne({
    siteId,
    categoryId: categoryIdStr,
    productId,
    createdAt: now,
    updatedAt: now,
  })

  await getDb()
    .collection(CATEGORIES)
    .updateOne({ _id: new ObjectId(categoryId), siteId }, { $inc: { productCount: 1 } })

  await getDb().collection(PRODUCTS).updateOne(
    { _id: new ObjectId(productId), siteId },
    {
      $addToSet: { linkedCategories: { categoryId: categoryIdStr } },
      $set: { updatedAt: now },
    },
  )

  return { success: true as const, relationId: String(insertedId) }
}

export async function removeProductFromCategory(
  siteId: string,
  categoryId: string,
  productId: string,
) {
  const categoryIdStr = String(categoryId)
  const result = await getDb().collection(CATEGORY_PRODUCTS).deleteOne({
    siteId,
    categoryId: categoryIdStr,
    productId,
  })

  if (result.deletedCount === 0) {
    throw serviceError('Product not found in category', 404)
  }

  const now = moment().utc().toDate()

  await getDb()
    .collection(CATEGORIES)
    .updateOne({ _id: new ObjectId(categoryId), siteId }, { $inc: { productCount: -1 } })

  await getDb().collection(PRODUCTS).updateOne(
    { _id: new ObjectId(productId), siteId },
    {
      $pull: { linkedCategories: { categoryId: categoryIdStr } } as any,
      $set: { updatedAt: now },
    },
  )
}

/** PUT { siteId, categoryId, productIdsToAdd?, productIdsToRemove? } — same logic as web-app /api/site/store/category-products/sync. */
export async function syncCategoryProducts(body: {
  siteId: string
  categoryId: string
  productIdsToAdd?: string[]
  productIdsToRemove?: string[]
}) {
  const { siteId, categoryId, productIdsToAdd, productIdsToRemove } = body
  if (!siteId || !categoryId || !ObjectId.isValid(siteId) || !ObjectId.isValid(categoryId)) {
    throw serviceError('Invalid siteId or categoryId', 400)
  }

  const toRemove = [
    ...new Set((Array.isArray(productIdsToRemove) ? productIdsToRemove : []).map(String)),
  ]
  const toAdd = [...new Set((Array.isArray(productIdsToAdd) ? productIdsToAdd : []).map(String))]

  const db = getDb()
  const categories = db.collection(CATEGORIES)
  const cp = db.collection(CATEGORY_PRODUCTS)
  const products = db.collection(PRODUCTS)
  const siteIdStr = String(siteId)
  const categoryIdStr = String(categoryId)
  const catFilter = { _id: new ObjectId(categoryId), siteId: siteIdStr }
  const link = { siteId: siteIdStr, categoryId: categoryIdStr }
  const linkedCategoryEntry = { categoryId: categoryIdStr }

  if (!(await categories.findOne(catFilter))) {
    throw serviceError('Category not found', 404)
  }

  const now = moment().utc().toDate()

  if (toRemove.length) {
    await cp.deleteMany({ ...link, productId: { $in: toRemove } })
    await products.updateMany(
      {
        siteId: siteIdStr,
        _id: { $in: toRemove.filter(ObjectId.isValid).map((id) => new ObjectId(id)) },
      },
      {
        $pull: { linkedCategories: { categoryId: categoryIdStr } } as any,
        $set: { updatedAt: now },
      },
    )
  }

  if (toAdd.length) {
    const linked = await cp
      .find({ ...link, productId: { $in: toAdd } })
      .project({ productId: 1 })
      .toArray()
    const skip = new Set(linked.map((d) => d.productId))
    const newIds = toAdd.filter((id) => !skip.has(id))
    if (newIds.length) {
      await cp.insertMany(
        newIds.map((productId) => ({
          ...link,
          productId,
          createdAt: now,
          updatedAt: now,
        })),
      )
      await products.updateMany(
        {
          siteId: siteIdStr,
          _id: { $in: newIds.filter(ObjectId.isValid).map((id) => new ObjectId(id)) },
        },
        {
          $addToSet: { linkedCategories: linkedCategoryEntry },
          $set: { updatedAt: now },
        },
      )
    }
  }

  const productCount = await cp.countDocuments(link)
  await categories.updateOne(catFilter, { $set: { productCount, updatedAt: now } })

  return { success: true as const, productCount }
}

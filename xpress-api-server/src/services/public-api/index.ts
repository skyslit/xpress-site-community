import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { getDb } from '../../db'
import { getCountryByCode } from '../site-creation/countries'
import { toPublicCategory, toPublicOrder, toPublicProduct } from './mappers'

export const PUBLIC_API_MAX_LIMIT = 100

export class PublicApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const objectIdSchema = z.string().regex(/^[a-fA-F0-9]{24}$/)

const paginationSchema = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PUBLIC_API_MAX_LIMIT).default(20),
}

export const listProductsQuerySchema = z.object({
  ...paginationSchema,
  search: z.string().trim().max(200).optional(),
  stock: z.enum(['in_stock', 'out_of_stock']).optional(),
})

export const listCategoriesQuerySchema = z.object({
  ...paginationSchema,
  search: z.string().trim().max(200).optional(),
})

export const listCategoryProductsQuerySchema = z.object({ ...paginationSchema })

const isoDate = z.iso.datetime({ offset: true }).transform((value) => new Date(value))

/** `pending` orders are abandoned checkouts and never leave the API. */
export const PUBLIC_ORDER_STATUSES = [
  'placed',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
] as const

export const PUBLIC_PAYMENT_STATUSES = [
  'pending',
  'paid',
  'partially_paid',
  'failed',
  'refunded',
  'partially_refunded',
] as const

export const listOrdersQuerySchema = z.object({
  ...paginationSchema,
  status: z.enum(PUBLIC_ORDER_STATUSES).optional(),
  paymentStatus: z.enum(PUBLIC_PAYMENT_STATUSES).optional(),
  createdAfter: isoDate.optional(),
  createdBefore: isoDate.optional(),
  updatedAfter: isoDate.optional(),
  /** The number the merchant and customer see, such as "1042". A leading "#" is ignored. */
  orderNumber: z.string().trim().min(1).max(100).transform((value) => value.replace(/^#/, '').trim()).pipe(z.string().min(1)).optional(),
})

type Pagination = { page: number; limit: number }

function pageResult<T>(data: T[], totalCount: number, { page, limit }: Pagination) {
  const totalPages = Math.ceil(totalCount / limit)
  return {
    data,
    pagination: { page, limit, totalCount, totalPages, hasNextPage: page < totalPages },
  }
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function requireObjectId(id: string, label: string): ObjectId {
  if (!objectIdSchema.safeParse(id).success) {
    throw new PublicApiError(404, 'not_found', `${label} not found`)
  }
  return new ObjectId(id)
}

const currencyCache = new Map<string, { value: string; at: number }>()
const CURRENCY_TTL_MS = 5 * 60 * 1000

/** ISO 4217 code of the site's prices, e.g. "INR". */
export async function getSiteCurrency(siteId: string): Promise<string> {
  const cached = currencyCache.get(siteId)
  if (cached && Date.now() - cached.at < CURRENCY_TTL_MS) return cached.value

  const site = await getDb()
    .collection('sites')
    .findOne(
      { _id: new ObjectId(siteId) },
      { projection: { 'site.meta.currencyIso': 1, 'site.meta.countryCode': 1 } },
    )
  if (!site) throw new PublicApiError(404, 'not_found', 'Site not found')

  const meta = site.site?.meta ?? {}
  const value =
    (typeof meta.currencyIso === 'string' && meta.currencyIso) ||
    getCountryByCode(meta.countryCode).currencyIso ||
    'INR'
  currencyCache.set(siteId, { value, at: Date.now() })
  return value
}

// ---- Products ----

export async function listPublicProducts(
  siteId: string,
  query: z.infer<typeof listProductsQuerySchema>,
) {
  const filter: Record<string, unknown> = { siteId }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' }
    filter.$or = [{ name: regex }, { description: regex }, { brand: regex }, { productCode: regex }]
  }
  if (query.stock === 'in_stock') filter.inStock = true
  if (query.stock === 'out_of_stock') filter.inStock = false

  return listProductsByFilter(siteId, filter, query)
}

async function listProductsByFilter(
  siteId: string,
  filter: Record<string, unknown>,
  pagination: Pagination,
) {
  const products = getDb().collection('products')
  const [currency, totalCount, docs] = await Promise.all([
    getSiteCurrency(siteId),
    products.countDocuments(filter),
    products
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((pagination.page - 1) * pagination.limit)
      .limit(pagination.limit)
      .toArray(),
  ])
  return pageResult(
    docs.map((doc) => toPublicProduct(doc, currency)),
    totalCount,
    pagination,
  )
}

export async function getPublicProduct(siteId: string, productId: string) {
  const _id = requireObjectId(productId, 'Product')
  const [currency, doc] = await Promise.all([
    getSiteCurrency(siteId),
    getDb().collection('products').findOne({ _id, siteId }),
  ])
  if (!doc) throw new PublicApiError(404, 'not_found', 'Product not found')
  return { data: toPublicProduct(doc, currency) }
}

// ---- Categories ----

export async function listPublicCategories(
  siteId: string,
  query: z.infer<typeof listCategoriesQuerySchema>,
) {
  const filter: Record<string, unknown> = { siteId }
  if (query.search) {
    const regex = { $regex: escapeRegex(query.search), $options: 'i' }
    filter.$or = [{ title: regex }, { subtitle: regex }]
  }

  const coll = getDb().collection('categories')
  const [totalCount, docs] = await Promise.all([
    coll.countDocuments(filter),
    coll
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
  ])
  return pageResult(docs.map(toPublicCategory), totalCount, query)
}

export async function getPublicCategory(siteId: string, categoryId: string) {
  const _id = requireObjectId(categoryId, 'Category')
  const doc = await getDb().collection('categories').findOne({ _id, siteId })
  if (!doc) throw new PublicApiError(404, 'not_found', 'Category not found')
  return { data: toPublicCategory(doc) }
}

export async function listPublicCategoryProducts(
  siteId: string,
  categoryId: string,
  pagination: z.infer<typeof listCategoryProductsQuerySchema>,
) {
  await getPublicCategory(siteId, categoryId)

  const relations = await getDb()
    .collection('categoryProducts')
    .find({ siteId, categoryId })
    .project({ productId: 1 })
    .toArray()
  const productIds = relations
    .map((relation) => relation.productId)
    .filter((id): id is string => typeof id === 'string' && ObjectId.isValid(id))
    .map((id) => new ObjectId(id))

  if (productIds.length === 0) return pageResult([], 0, pagination)
  return listProductsByFilter(siteId, { siteId, _id: { $in: productIds } }, pagination)
}

// ---- Orders ----

export async function listPublicOrders(
  siteId: string,
  query: z.infer<typeof listOrdersQuerySchema>,
) {
  const filter: Record<string, unknown> = {
    siteId,
    status: query.status ?? { $ne: 'pending' },
  }
  if (query.paymentStatus) filter.paymentStatus = query.paymentStatus
  if (query.createdAfter || query.createdBefore) {
    filter.createdAt = {
      ...(query.createdAfter ? { $gte: query.createdAfter } : {}),
      ...(query.createdBefore ? { $lt: query.createdBefore } : {}),
    }
  }
  if (query.updatedAfter) filter.updatedAt = { $gte: query.updatedAfter }
  if (query.orderNumber) {
    filter.orderNumber = { $regex: `^${escapeRegex(query.orderNumber)}$`, $options: 'i' }
  }

  const orders = getDb().collection('orders')
  const [currency, totalCount, docs] = await Promise.all([
    getSiteCurrency(siteId),
    orders.countDocuments(filter),
    orders
      .find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .toArray(),
  ])
  return pageResult(
    docs.map((doc) => toPublicOrder(doc, currency)),
    totalCount,
    query,
  )
}

export async function getPublicOrder(siteId: string, orderId: string) {
  const _id = requireObjectId(orderId, 'Order')
  const [currency, doc] = await Promise.all([
    getSiteCurrency(siteId),
    getDb().collection('orders').findOne({ _id, siteId, status: { $ne: 'pending' } }),
  ])
  if (!doc) throw new PublicApiError(404, 'not_found', 'Order not found')
  return { data: toPublicOrder(doc, currency) }
}

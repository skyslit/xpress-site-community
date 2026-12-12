import { ObjectId } from 'mongodb'
import { z } from 'zod'
import { getDb } from '../../db'
import { getTaxSettings } from '../store-tax-settings'
import { resolveLineTax } from '../store-tax-settings/product-price'

/** Shared pagination — Expo pickers and offline sale both send up to limit=1000. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(50),
})

export const productsByIdsBodySchema = z.object({
  productIds: z.array(z.string()).default([]),
})

const MAX_BY_IDS = 100

const PICKER_PRODUCT_PROJECTION = {
  _id: 1,
  name: 1,
  price: 1,
  images: 1,
  inStock: 1,
  stockCount: 1,
} as const

export async function listProductsForPicker(
  siteId: string,
  page: number,
  limit: number,
  search?: string,
  full?: boolean,
) {
  const filter: Record<string, unknown> = { siteId }
  const q = search?.trim()
  if (q) {
    const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = { $regex: escapeRegex(q), $options: 'i' }
    filter.$or = [{ name: regex }, { description: regex }, { brand: regex }]
  }

  const skip = (page - 1) * limit
  const collection = getDb().collection('products')

  const [totalCount, products] = await Promise.all([
    collection.countDocuments(filter),
    collection
      .find(filter, full ? undefined : { projection: PICKER_PRODUCT_PROJECTION })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
  ])

  const totalPages = Math.max(1, Math.ceil(totalCount / limit))

  return {
    products,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

export async function getProductsByIds(siteId: string, productIds: string[]) {
  const objectIds = productIds
    .filter((x) => ObjectId.isValid(x))
    .slice(0, MAX_BY_IDS)
    .map((x) => new ObjectId(x))

  if (objectIds.length === 0) return []

  const [docs, taxSettings] = await Promise.all([
    getDb()
      .collection('products')
      .find(
        { siteId, _id: { $in: objectIds } },
        {
          projection: {
            _id: 1,
            name: 1,
            images: 1,
            price: 1,
            originalPrice: 1,
            useProductTaxSettings: 1,
            gstRate: 1,
            priceIncludesTax: 1,
          },
        },
      )
      .toArray(),
    getTaxSettings(siteId),
  ])

  return docs.map((doc) => {
    const price = typeof doc.price === 'number' ? doc.price : 0
    const originalPrice =
      typeof doc.originalPrice === 'number' && Number.isFinite(doc.originalPrice) ? doc.originalPrice : null
    const tax = resolveLineTax(price, originalPrice ?? price, {
      useProductTaxSettings: doc.useProductTaxSettings,
      gstRate: doc.gstRate,
      priceIncludesTax: doc.priceIncludesTax,
    }, taxSettings)
    return {
      _id: String(doc._id),
      name: typeof doc.name === 'string' ? doc.name : '',
      price,
      originalPrice,
      images: Array.isArray(doc.images) ? doc.images.filter((x) => typeof x === 'string') : [],
      gstRate: tax.gstRate,
      taxInclusive: tax.taxInclusive,
      taxAmount: tax.taxAmount,
      payablePrice: tax.payablePrice,
      originalTaxAmount: tax.originalTaxAmount,
      payableOriginalPrice: tax.payableOriginalPrice,
    }
  })
}

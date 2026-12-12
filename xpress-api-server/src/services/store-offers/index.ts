import { ObjectId } from 'mongodb'
import { getDb } from '../../db'
import { getTaxSettings } from '../store-tax-settings'
import { resolveLineTax, roundMoney } from '../store-tax-settings/product-price'
import {
  parseOfferBody,
  parseSetOfferStatusBody,
  serviceError,
  type ListOffersQuery,
  type OfferInput,
} from './schemas'

const COLLECTION = 'store-offers'
const MAX_COMBO_PRODUCTS = 5

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

type ComboLine = {
  productId: string
  name: string
  price: number
  originalPrice: number
  gstRate: number
  taxInclusive: boolean
  taxAmount: number
  payablePrice: number
  originalTaxAmount: number
  payableOriginalPrice: number
  comboLinePrice: number
}

function toPaise(amount: number): number {
  return Math.round(roundMoney(amount) * 100)
}

/** Same basis as dashboard `lineBase` / cart `lineBasis` for comboPriceIncludesTax. */
function lineBaseForCombo(line: Omit<ComboLine, 'comboLinePrice'>, includesTax: boolean): number {
  if (includesTax) return line.payablePrice
  if (line.taxInclusive && line.gstRate > 0) {
    return roundMoney(Math.max(0, line.price - line.taxAmount))
  }
  return line.price
}

function toIso(value: unknown): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString()
  if (typeof value === 'string' && value.trim()) {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }
  return null
}

function serializeOffer(doc: Record<string, unknown>) {
  return {
    ...doc,
    _id: String(doc._id),
    enabled: doc.enabled !== false,
    showEndCountdown: doc.showEndCountdown === true,
    startsAt: toIso(doc.startsAt),
    endsAt: toIso(doc.endsAt),
  }
}

function firstImage(images: unknown): string | null {
  if (!Array.isArray(images)) return null
  const first = images.find((item) => typeof item === 'string' && item.trim())
  return typeof first === 'string' ? first : null
}

function isProductInStock(product: {
  isDigital?: unknown
  inStock?: unknown
  hasProductOptions?: unknown
  productOptions?: unknown
}): boolean {
  // Digital availability is product.inStock (download links exist), not option stock.
  if (product.isDigital === true) {
    return product.inStock === true
  }

  const options = Array.isArray(product.productOptions) ? product.productOptions : []
  if (options.length === 0) return false

  const optionStock = (opt: unknown): number => {
    if (!opt || typeof opt !== 'object') return 0
    return Number.parseInt(String((opt as { stock?: unknown }).stock ?? 0), 10) || 0
  }

  if (product.hasProductOptions === false) {
    return optionStock(options[0]) > 0
  }
  return options.some((opt) => optionStock(opt) > 0)
}

type LiveProductDoc = {
  images?: unknown
  isDigital?: unknown
  inStock?: unknown
  hasProductOptions?: unknown
  productOptions?: unknown
}

async function attachProductLiveState<T extends Record<string, unknown>>(
  siteId: string,
  offers: T[],
): Promise<T[]> {
  const ids = new Set<string>()
  for (const offer of offers) {
    if (!Array.isArray(offer.products)) continue
    for (const line of offer.products) {
      if (!line || typeof line !== 'object') continue
      const productId = (line as { productId?: unknown }).productId
      if (typeof productId === 'string' && ObjectId.isValid(productId)) ids.add(productId)
    }
  }

  const productsById = new Map<string, LiveProductDoc>()
  if (ids.size > 0) {
    const docs = await getDb()
      .collection('products')
      .find(
        { siteId, _id: { $in: [...ids].map((id) => new ObjectId(id)) } },
        {
          projection: {
            images: 1,
            isDigital: 1,
            inStock: 1,
            hasProductOptions: 1,
            'productOptions.stock': 1,
          },
        },
      )
      .toArray()
    for (const doc of docs) {
      productsById.set(String(doc._id), doc as LiveProductDoc)
    }
  }

  return offers.map((offer) => {
    if (!Array.isArray(offer.products)) return offer
    return {
      ...offer,
      products: offer.products.map((line) => {
        if (!line || typeof line !== 'object') return line
        const productId = String((line as { productId?: unknown }).productId ?? '')
        const live = productsById.get(productId)
        const deleted = !live
        return {
          ...(line as Record<string, unknown>),
          image: live ? firstImage(live.images) : null,
          deleted,
          inStock: deleted ? false : isProductInStock(live),
        }
      }),
    }
  })
}

function parseOptionalDate(value: string | null | undefined, label: string): Date | null {
  if (value == null || value.trim() === '') return null
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) throw serviceError(`Invalid ${label}`, 400)
  return parsed
}

function optionalQuantity(value: number | null | undefined, label: string): number | null {
  if (value == null) return null
  if (!Number.isInteger(value) || value < 1) {
    throw serviceError(`${label} must be a whole number of at least 1`, 400)
  }
  return value
}

function parseValidity(input: OfferInput) {
  const startsAt = parseOptionalDate(input.startsAt, 'start date')
  const endsAt = parseOptionalDate(input.endsAt, 'end date')
  if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) {
    throw serviceError('End must be after the start', 400)
  }
  return {
    enabled: input.enabled !== false,
    showEndCountdown: input.showEndCountdown === true,
    startsAt,
    endsAt,
  }
}

async function buildComboSnapshot(siteId: string, input: OfferInput) {
  const name = input.name.trim()
  if (!name) throw serviceError('Offer name is required', 400)
  if (name.length > 80) throw serviceError('Offer name must be 80 characters or less', 400)
  if (input.type !== 'combo') {
    throw serviceError('Only combo offers can be saved', 400)
  }

  const productIds = input.productIds.map((id) => id.trim()).filter(Boolean)
  const uniqueIds = [...new Set(productIds)]
  if (uniqueIds.length !== productIds.length) {
    throw serviceError('Each product can only be added once', 400)
  }
  if (uniqueIds.length < 1 || uniqueIds.length > MAX_COMBO_PRODUCTS) {
    throw serviceError(`A combo offer needs between 1 and ${MAX_COMBO_PRODUCTS} products`, 400)
  }
  if (uniqueIds.some((id) => !ObjectId.isValid(id))) {
    throw serviceError('Invalid product id', 400)
  }

  const [docs, taxSettings] = await Promise.all([
    getDb()
      .collection('products')
      .find(
        { siteId, _id: { $in: uniqueIds.map((id) => new ObjectId(id)) } },
        {
          projection: {
            name: 1,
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

  const byId = new Map(docs.map((doc) => [String(doc._id), doc]))
  if (byId.size !== uniqueIds.length) {
    throw serviceError('One or more products were not found', 400)
  }

  const productRows: Omit<ComboLine, 'comboLinePrice'>[] = uniqueIds.map((productId) => {
    const doc = byId.get(productId)!
    const price = typeof doc.price === 'number' && Number.isFinite(doc.price) ? doc.price : 0
    const originalRaw = doc.originalPrice
    const originalPrice =
      typeof originalRaw === 'number' && Number.isFinite(originalRaw) ? originalRaw : price
    const tax = resolveLineTax(price, originalPrice, {
      useProductTaxSettings: doc.useProductTaxSettings,
      gstRate: doc.gstRate,
      priceIncludesTax: doc.priceIncludesTax,
    }, taxSettings)
    return {
      productId,
      name: typeof doc.name === 'string' ? doc.name : '',
      price: roundMoney(price),
      originalPrice: roundMoney(originalPrice),
      ...tax,
    }
  })

  const totalPrice = roundMoney(productRows.reduce((sum, line) => sum + line.payablePrice, 0))
  const totalOriginalPrice = roundMoney(productRows.reduce((sum, line) => sum + line.payableOriginalPrice, 0))
  const comboPrice = roundMoney(input.comboPrice)
  const includesTax = input.comboPriceIncludesTax !== false

  if (!Number.isFinite(input.comboPrice) || comboPrice < 0) {
    throw serviceError('Combo price must be at least 0', 400)
  }
  if (comboPrice > totalPrice) {
    throw serviceError('Combo price cannot be higher than the selling total', 400)
  }

  const bases = productRows.map((line) => lineBaseForCombo(line, includesTax))
  const basisPaise = bases.map((base) => toPaise(base))
  const basisTotalPaise = basisPaise.reduce((sum, value) => sum + value, 0)
  const comboPaise = toPaise(comboPrice)
  if (comboPaise > basisTotalPaise) {
    throw serviceError('Combo price cannot be higher than the selling total', 400)
  }

  if (input.productLinePrices.length !== uniqueIds.length) {
    throw serviceError('Each combo product needs a line price', 400)
  }
  const byProduct = new Map<string, number>()
  for (const row of input.productLinePrices) {
    const productId = row.productId.trim()
    if (!productId || byProduct.has(productId)) {
      throw serviceError('Invalid product line prices', 400)
    }
    if (row.comboLinePrice < 0) {
      throw serviceError('Combo line price must be at least 0', 400)
    }
    byProduct.set(productId, roundMoney(row.comboLinePrice))
  }
  const keptPaise = uniqueIds.map((productId, index) => {
    const kept = byProduct.get(productId)
    if (kept == null) throw serviceError('Each combo product needs a line price', 400)
    const keptAsPaise = toPaise(kept)
    if (keptAsPaise > basisPaise[index]) {
      throw serviceError('A combo line price cannot exceed that product’s price', 400)
    }
    return keptAsPaise
  })
  if (keptPaise.reduce((sum, value) => sum + value, 0) !== comboPaise) {
    throw serviceError('Product line prices must add up to the combo price', 400)
  }

  const products: ComboLine[] = productRows.map((line, index) => ({
    ...line,
    comboLinePrice: keptPaise[index] / 100,
  }))

  return {
    type: 'combo' as const,
    name,
    products,
    totalPrice,
    totalOriginalPrice,
    comboPrice,
    comboPriceIncludesTax: includesTax,
    maxQuantityPerOrder: optionalQuantity(input.maxQuantityPerOrder, 'Max quantity per order'),
    maxOrderQuantity: optionalQuantity(input.maxOrderQuantity, 'Max order quantity'),
    discountAmount: roundMoney(totalPrice - comboPrice),
    ...parseValidity(input),
  }
}

export async function listOffers(query: ListOffersQuery) {
  const { siteId, type, page, limit, search } = query
  const filter: Record<string, unknown> = { siteId }
  if (type) filter.type = type
  const q = search?.trim()
  if (q) {
    filter.name = { $regex: escapeRegex(q), $options: 'i' }
  }

  const collection = getDb().collection(COLLECTION)
  const skip = (page - 1) * limit
  const [totalCount, docs] = await Promise.all([
    collection.countDocuments(filter),
    collection.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
  ])
  const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / limit)

  const offers = await attachProductLiveState(
    siteId,
    docs.map((doc) => serializeOffer(doc as Record<string, unknown>)),
  )

  return {
    offers,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

export async function getOffer(siteId: string, offerId: string) {
  const doc = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId, _id: new ObjectId(offerId) })
  if (!doc) throw serviceError('Offer not found', 404)
  const [offer] = await attachProductLiveState(siteId, [serializeOffer(doc as Record<string, unknown>)])
  return offer
}

export async function createOffer(siteId: string, body: unknown) {
  const fields = await buildComboSnapshot(siteId, parseOfferBody(body))
  const now = new Date()
  const result = await getDb().collection(COLLECTION).insertOne({
    siteId,
    ...fields,
    createdAt: now,
    updatedAt: now,
  })
  return getOffer(siteId, String(result.insertedId))
}

export async function updateOffer(siteId: string, offerId: string, body: unknown) {
  const existing = await getDb()
    .collection(COLLECTION)
    .findOne({ siteId, _id: new ObjectId(offerId) })
  if (!existing) throw serviceError('Offer not found', 404)

  const fields = await buildComboSnapshot(siteId, parseOfferBody(body))
  await getDb().collection(COLLECTION).updateOne(
    { siteId, _id: new ObjectId(offerId) },
    { $set: { ...fields, updatedAt: new Date() } },
  )
  return getOffer(siteId, offerId)
}

export async function setOfferStatus(siteId: string, offerId: string, body: unknown) {
  const { enabled } = parseSetOfferStatusBody(body)
  const result = await getDb().collection(COLLECTION).updateOne(
    { siteId, _id: new ObjectId(offerId) },
    { $set: { enabled, updatedAt: new Date() } },
  )
  if (result.matchedCount === 0) throw serviceError('Offer not found', 404)
  return getOffer(siteId, offerId)
}

export async function deleteOffer(siteId: string, offerId: string) {
  const db = getDb()
  const result = await db
    .collection(COLLECTION)
    .deleteOne({ siteId, _id: new ObjectId(offerId) })
  if (result.deletedCount === 0) throw serviceError('Offer not found', 404)

  // Change-stream deletes have no fullDocument/siteId unless pre-images are on;
  // touch sites so the cache sidecar can purge (same pattern as page/product delete).
  await db.collection('sites').updateOne(
    { _id: new ObjectId(siteId) },
    { $set: { updatedAt: new Date() } },
  )
}

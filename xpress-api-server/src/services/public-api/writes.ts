import crypto from 'node:crypto'
import { z } from 'zod'
import { getDb } from '../../db'
import {
  addProductToCategory,
  createCategory,
  deleteCategory,
  removeProductFromCategory,
  updateCategory,
} from '../store-categories'
import { updateOrderShipping } from '../store-orders/update-order-shipping'
import { updateOrderStatus } from '../store-orders/update-order-status'
import { createProduct } from '../store-products/create-product'
import { deleteProduct } from '../store-products/delete-product'
import { updateProduct } from '../store-products/update-product'
import {
  getPublicCategory,
  getPublicOrder,
  getPublicProduct,
  PUBLIC_ORDER_STATUSES,
  PUBLIC_PAYMENT_STATUSES,
  PublicApiError,
  requireObjectId,
} from './index'

/**
 * Public API writes. Each one goes through the same service the dashboard uses, so side effects
 * (customer emails and WhatsApp on status changes, stock and coupon counts, brand sync) match.
 */

const ERROR_CODES: Record<number, string> = { 400: 'invalid_request', 404: 'not_found', 409: 'conflict' }

/** Turns a dashboard service error ({ status }) into a public API error. */
function asPublicError(error: unknown): unknown {
  if (error instanceof PublicApiError) return error
  const status =
    error && typeof error === 'object' && 'status' in error && typeof error.status === 'number'
      ? error.status
      : 0
  if (ERROR_CODES[status] && error instanceof Error) {
    return new PublicApiError(status, ERROR_CODES[status], error.message)
  }
  return error
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    throw asPublicError(error)
  }
}

/** Validates a JSON body, ignoring a siteId copied into it, and rejects unknown fields. */
export function parseBody<T extends z.ZodType>(schema: T, body: unknown): z.infer<T> {
  const { siteId: _siteId, ...rest } =
    body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {}
  const parsed = schema.safeParse(rest)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const field = issue?.path.join('.')
    const message =
      issue?.code === 'unrecognized_keys'
        ? `Unknown field: ${issue.keys.join(', ')}`
        : field
          ? `${field}: ${issue.message}`
          : (issue?.message ?? 'Invalid request')
    throw new PublicApiError(400, 'invalid_request', message)
  }
  return parsed.data
}

// ---- Products ----

const optionValueInput = z.strictObject({
  slug: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().min(1).max(100),
  stockCount: z.number().int().min(0),
})

const optionsInput = z
  .strictObject({
    title: z.string().trim().min(1).max(100),
    values: z.array(optionValueInput).min(1).max(100),
  })
  .nullable()

const taxInput = z
  .strictObject({
    rate: z.number().min(0).max(100),
    hsnSacCode: z.string().trim().max(20).default(''),
    priceIncludesTax: z.boolean(),
  })
  .nullable()

const productFields = {
  name: z.string().trim().min(1).max(200),
  description: z.string().max(10000),
  sku: z.string().trim().max(100),
  brand: z.string().trim().max(100),
  price: z.number().min(0),
  compareAtPrice: z.number().min(0).nullable(),
  inStock: z.boolean(),
  stockCount: z.number().int().min(0),
  options: optionsInput,
  tax: taxInput,
}

export const createProductBody = z.strictObject({
  ...productFields,
  name: productFields.name,
  price: productFields.price,
  description: productFields.description.optional(),
  sku: productFields.sku.optional(),
  brand: productFields.brand.optional(),
  compareAtPrice: productFields.compareAtPrice.optional(),
  inStock: productFields.inStock.optional(),
  stockCount: productFields.stockCount.optional(),
  options: productFields.options.optional(),
  tax: productFields.tax.optional(),
  isDigital: z.boolean().optional(),
})

export const updateProductBody = z
  .strictObject(productFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field to update')

type ProductInput = Partial<z.infer<typeof createProductBody>>

const STOCK_FIELDS = ['inStock', 'stockCount', 'options'] as const

/** Maps public field names onto the dashboard's product document fields. */
function toInternalProduct(input: ProductInput): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  if (input.name !== undefined) out.name = input.name
  if (input.description !== undefined) out.description = input.description
  if (input.sku !== undefined) out.productCode = input.sku
  if (input.brand !== undefined) out.brand = input.brand
  if (input.price !== undefined) out.price = input.price
  if (input.compareAtPrice !== undefined) out.originalPrice = input.compareAtPrice
  if (input.isDigital !== undefined) out.isDigital = input.isDigital
  if (input.stockCount !== undefined) out.stockCount = input.stockCount
  if (input.inStock !== undefined) out.inStock = input.inStock

  if (input.options === null) {
    out.productOptions = []
    out.hasProductOptions = false
  } else if (input.options) {
    const slugs = new Set<string>()
    out.productOptionTitle = input.options.title
    out.productOptions = input.options.values.map((value) => {
      // Same shape the dashboard generates; keep sending a value's slug to preserve it.
      const slug = value.slug ?? `option-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`
      if (slugs.has(slug)) {
        throw new PublicApiError(400, 'invalid_request', `options.values: duplicate slug "${slug}"`)
      }
      slugs.add(slug)
      return { slug, title: value.title, stock: value.stockCount, inStock: value.stockCount > 0 }
    })
    out.hasProductOptions = true
  }

  // As in the dashboard, availability follows stock unless the caller says otherwise.
  if (input.inStock === undefined) {
    if (Array.isArray(out.productOptions) && out.hasProductOptions === true) {
      out.inStock = (out.productOptions as Array<{ stock: number }>).some((o) => o.stock > 0)
    } else if (input.stockCount !== undefined) {
      out.inStock = input.stockCount > 0
    }
  }

  if (input.tax === null) {
    out.useProductTaxSettings = false
  } else if (input.tax) {
    out.useProductTaxSettings = true
    out.gstRate = input.tax.rate
    out.hsnSacCode = input.tax.hsnSacCode
    out.priceIncludesTax = input.tax.priceIncludesTax
  }
  return out
}

export async function createPublicProduct(siteId: string, input: z.infer<typeof createProductBody>) {
  if (input.isDigital && STOCK_FIELDS.some((field) => input[field] !== undefined)) {
    throw new PublicApiError(400, 'invalid_request', 'Digital products have no stock or options')
  }
  const created = await run(() => createProduct(siteId, toInternalProduct(input)))
  return getPublicProduct(siteId, String(created._id))
}

export async function updatePublicProduct(
  siteId: string,
  productId: string,
  input: z.infer<typeof updateProductBody>,
) {
  const _id = requireObjectId(productId, 'Product')
  const existing = await getDb()
    .collection('products')
    .findOne({ _id, siteId }, { projection: { isDigital: 1 } })
  if (!existing) throw new PublicApiError(404, 'not_found', 'Product not found')
  if (existing.isDigital === true && STOCK_FIELDS.some((field) => input[field] !== undefined)) {
    throw new PublicApiError(400, 'invalid_request', 'Digital products have no stock or options')
  }

  await run(() => updateProduct(siteId, { productId, ...toInternalProduct(input) }))
  return getPublicProduct(siteId, productId)
}

export async function deletePublicProduct(siteId: string, productId: string) {
  requireObjectId(productId, 'Product')
  const result = await run(() => deleteProduct(siteId, productId))
  if (result.blockedByOffers) {
    const names = result.offers.map((offer) => offer.name).join(', ')
    throw new PublicApiError(
      409,
      'conflict',
      `This product is part of an offer (${names}). Remove it from the offer first.`,
    )
  }
  return { data: { id: productId, deleted: true } }
}

// ---- Categories ----

export const createCategoryBody = z.strictObject({
  title: z.string().trim().min(1).max(100),
  subtitle: z.string().trim().max(200).optional(),
  isFeatured: z.boolean().optional(),
})

export const updateCategoryBody = createCategoryBody
  .partial()
  .refine((value) => Object.keys(value).length > 0, 'Send at least one field to update')

export async function createPublicCategory(siteId: string, input: z.infer<typeof createCategoryBody>) {
  const created = await run(() => createCategory(siteId, input))
  return getPublicCategory(siteId, String(created._id))
}

export async function updatePublicCategory(
  siteId: string,
  categoryId: string,
  input: z.infer<typeof updateCategoryBody>,
) {
  requireObjectId(categoryId, 'Category')
  await run(() => updateCategory(siteId, categoryId, input))
  return getPublicCategory(siteId, categoryId)
}

export async function deletePublicCategory(siteId: string, categoryId: string) {
  requireObjectId(categoryId, 'Category')
  await run(() => deleteCategory(siteId, categoryId))
  return { data: { id: categoryId, deleted: true } }
}

/** Idempotent: adding a product that is already in the category succeeds. */
export async function addPublicCategoryProduct(siteId: string, categoryId: string, productId: string) {
  requireObjectId(categoryId, 'Category')
  requireObjectId(productId, 'Product')
  try {
    await run(() => addProductToCategory(siteId, categoryId, productId))
  } catch (error) {
    if (!(error instanceof PublicApiError && error.status === 409)) throw error
  }
  return { data: { categoryId, productId, inCategory: true } }
}

export async function removePublicCategoryProduct(siteId: string, categoryId: string, productId: string) {
  requireObjectId(categoryId, 'Category')
  requireObjectId(productId, 'Product')
  await getPublicCategory(siteId, categoryId)
  await run(() => removeProductFromCategory(siteId, categoryId, productId))
  return { data: { categoryId, productId, inCategory: false } }
}

// ---- Orders ----

const trackingInput = z
  .strictObject({
    courier: z.string().trim().max(100).nullable().optional(),
    trackingId: z.string().trim().max(200).nullable().optional(),
  })
  .refine((value) => value.courier !== undefined || value.trackingId !== undefined, 'Send courier or trackingId')
  .nullable()

export const updateOrderBody = z
  .strictObject({
    status: z.enum(PUBLIC_ORDER_STATUSES).optional(),
    paymentStatus: z.enum(PUBLIC_PAYMENT_STATUSES).optional(),
    tracking: trackingInput.optional(),
  })
  .refine(
    (value) => value.status !== undefined || value.paymentStatus !== undefined || value.tracking !== undefined,
    'Send status, paymentStatus or tracking',
  )

/**
 * Orders can't be created through the API, only moved along. Tracking is saved before a status
 * change so a "shipped" notification already carries it. A status or payment status equal to the
 * current one is skipped, so retries don't send the customer duplicate notifications.
 */
export async function updatePublicOrder(
  siteId: string,
  orderId: string,
  input: z.infer<typeof updateOrderBody>,
) {
  const { data: current } = await getPublicOrder(siteId, orderId)

  if (input.tracking !== undefined) {
    // The stored tracking object is replaced whole, so carry over the field not being changed.
    const tracking =
      input.tracking === null
        ? { courier: null, trackingId: null }
        : {
            courier: input.tracking.courier !== undefined ? input.tracking.courier : (current.tracking?.courier ?? null),
            trackingId:
              input.tracking.trackingId !== undefined ? input.tracking.trackingId : (current.tracking?.trackingId ?? null),
          }
    await run(() => updateOrderShipping(siteId, orderId, tracking))
  }

  const status = input.status !== undefined && input.status !== current.status ? input.status : undefined
  const paymentStatus =
    input.paymentStatus !== undefined && input.paymentStatus !== current.paymentStatus
      ? input.paymentStatus
      : undefined
  if (status || paymentStatus) {
    await run(() => updateOrderStatus(siteId, orderId, { status, paymentStatus }))
  }

  return getPublicOrder(siteId, orderId)
}

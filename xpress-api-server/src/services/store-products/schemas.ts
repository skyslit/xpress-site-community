import { z } from 'zod'
import { serviceError, siteIdQuerySchema } from '../store-coupons/schemas'
import { MAX_EXPORT_SELECTED } from './export/constants'
import { productMediaItemSchema } from './product-media'

export { siteIdQuerySchema, serviceError } from '../store-coupons/schemas'

export const stockFilterSchema = z.enum(['inStock', 'outOfStock', 'unavailable'])

export const listProductsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  page: z.coerce.number().int().min(1).default(1),
  // Expo link-product / catalog pickers send limit=1000 (same as web-app list).
  limit: z.coerce.number().int().min(1).max(1000).default(20),
  search: z.string().optional(),
  stockFilter: stockFilterSchema.optional(),
})

export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>

export const listUnpublishedProductsQuerySchema = z.object({
  siteId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'A valid siteId query parameter is required'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().optional(),
})

export type ListUnpublishedProductsQuery = z.infer<typeof listUnpublishedProductsQuerySchema>

export const publishUnpublishedProductBodySchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'productId is required'),
})

export type PublishUnpublishedProductBody = z.infer<typeof publishUnpublishedProductBodySchema>

export const productIdParamSchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product id'),
})

export const getProductQuerySchema = siteIdQuerySchema.extend({
  unpublished: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

export const productOptionSchema = z.object({
  slug: z.string(),
  title: z.string(),
  stock: z.number(),
  inStock: z.boolean(),
})

export type ProductOption = z.infer<typeof productOptionSchema>

export const updateProductStockBodySchema = z
  .object({
    productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'productId is required'),
    stockCount: z.number().int().min(0).optional(),
    inStock: z.boolean().optional(),
    productOptions: z.array(productOptionSchema).optional(),
    unpublished: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.stockCount !== undefined ||
      data.inStock !== undefined ||
      data.productOptions !== undefined,
    { message: 'At least one stock field must be provided' },
  )

export type UpdateProductStockBody = z.infer<typeof updateProductStockBodySchema>

const imageOptionSchema = z.object({
  imageId: z.string(),
  fitMode: z.enum(['cover', 'fit']).optional(),
})

const weightAndDimensionsSchema = z.object({
  weight: z.number(),
  unit: z.enum(['kg', 'gm']),
})

export const createProductBodySchema = z.object({
  name: z.string().min(1, 'name is required'),
  price: z.number().min(0, 'price must be a non-negative number'),
  description: z.string().optional(),
  originalPrice: z.number().min(0).nullable().optional(),
  brand: z.string().optional(),
  productCode: z.string().optional(),
  images: z.array(z.string()).optional(),
  imageOptions: z.array(imageOptionSchema).optional(),
  media: z.array(productMediaItemSchema).optional(),
  inStock: z.boolean().optional(),
  stockCount: z.number().int().min(0).optional(),
  features: z.array(z.string()).optional(),
  specifications: z.record(z.string(), z.string()).optional(),
  isNew: z.boolean().optional(),
  isOnSale: z.boolean().optional(),
  isDigital: z.boolean().optional(),
  gstRate: z.number().optional(),
  hsnSacCode: z.string().optional(),
  priceIncludesTax: z.boolean().optional(),
  useProductTaxSettings: z.boolean().optional(),
  handlingFee: z
    .object({
      enabled: z.boolean(),
      amount: z.number().min(0),
      type: z.enum(['fixed', 'per_qty']),
      note: z.string().optional().default(''),
    })
    .optional(),
  isCustomisable: z.boolean().optional(),
  customisationRequired: z.boolean().optional(),
  customisationLabel: z.string().optional(),
  productOptions: z.array(productOptionSchema).optional(),
  hasProductOptions: z.boolean().optional(),
  productOptionTitle: z.string().optional(),
  weightAndDimensions: weightAndDimensionsSchema.nullable().optional(),
  minPurchaseQtyEnabled: z.boolean().optional(),
  minPurchaseQty: z.number().nullable().optional(),
  showStockOnStore: z.boolean().optional(),
  disableProductReview: z.boolean().optional(),
  disablePublicReviewSubmissions: z.boolean().optional(),
  requireManualApprovalForPublicReviewSubmissions: z.boolean().optional(),
  whatsappEnquiryEnabled: z.boolean().optional(),
  disableCart: z.boolean().optional(),
  disablePrice: z.boolean().optional(),
  offerMeta: z
    .record(
      z.string(),
      z.object({
        isFeatured: z.boolean(),
        sortIndex: z.number(),
      }),
    )
    .optional(),
  useProductWarranty: z.boolean().optional(),
  warrantyPeriodDays: z.number().int().min(0).optional(),
  warrantyNote: z.string().max(500).optional(),
  useProductReturnPolicy: z.boolean().optional(),
  returnWindowDays: z.number().int().min(0).max(999).optional(),
})

export type CreateProductBody = z.infer<typeof createProductBodySchema>

export const PRODUCT_OVERRIDE_UNSET_FIELDS = [
  'disableProductReview',
  'disablePublicReviewSubmissions',
  'requireManualApprovalForPublicReviewSubmissions',
  'whatsappEnquiryEnabled',
  'whatsappEnquiryButtonLabel',
  'whatsappEnquiryMessagePrefix',
  'disableCart',
  'disablePrice',
] as const

export const updateProductFullBodySchema = createProductBodySchema
  .partial()
  .extend({
    productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'productId is required'),
    unpublished: z.boolean().optional(),
    productSizeChartImageId: z.string().nullable().optional(),
    unsetFields: z.array(z.string()).optional(),
    syncSlugFromName: z.boolean().optional(),
  })
  .refine(
    (data) => {
      const {
        productId: _productId,
        unpublished: _unpublished,
        unsetFields,
        syncSlugFromName: _syncSlugFromName,
        ...fields
      } = data
      if (Array.isArray(unsetFields) && unsetFields.length > 0) return true
      return Object.values(fields).some((v) => v !== undefined)
    },
    { message: 'At least one update field must be provided' },
  )

export type UpdateProductFullBody = z.infer<typeof updateProductFullBodySchema>

export const duplicateProductBodySchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'productId is required'),
  name: z.string().min(1, 'name is required'),
})

export type DuplicateProductBody = z.infer<typeof duplicateProductBodySchema>

export const updateProductSlugBodySchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'productId is required'),
  slug: z.string().min(1, 'slug is required'),
})

export type UpdateProductSlugBody = z.infer<typeof updateProductSlugBodySchema>

const digitalLinkSchema = z.object({
  label: z.string().min(1),
  url: z.string().min(1),
})

export const saveDigitalAssetBodySchema = z.object({
  links: z.array(digitalLinkSchema).max(20),
})

export type SaveDigitalAssetBody = z.infer<typeof saveDigitalAssetBodySchema>

export const deleteProductQuerySchema = z.object({
  productId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'productId is required'),
  softDelete: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
})

export type DeleteProductQuery = z.infer<typeof deleteProductQuerySchema>

const STOCK_ONLY_KEYS = new Set([
  'productId',
  'stockCount',
  'inStock',
  'productOptions',
  'unpublished',
])

export function isStockOnlyUpdateBody(body: unknown): boolean {
  if (!body || typeof body !== 'object') return false
  const record = body as Record<string, unknown>
  const keys = Object.keys(record)
  if (!keys.includes('productId')) return false
  return keys.every((key) => STOCK_ONLY_KEYS.has(key))
}

export function parseUpdateProductStockBody(body: unknown): UpdateProductStockBody {
  const parsed = updateProductStockBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseUpdateProductFullBody(body: unknown): UpdateProductFullBody {
  const parsed = updateProductFullBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseDuplicateProductBody(body: unknown): DuplicateProductBody {
  const parsed = duplicateProductBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseUpdateProductSlugBody(body: unknown): UpdateProductSlugBody {
  const parsed = updateProductSlugBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseSaveDigitalAssetBody(body: unknown): SaveDigitalAssetBody {
  const parsed = saveDigitalAssetBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseDeleteProductQuery(query: unknown): DeleteProductQuery {
  const parsed = deleteProductQuerySchema.safeParse(query)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parseCreateProductBody(body: unknown): CreateProductBody {
  const parsed = createProductBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export function parsePublishUnpublishedProductBody(
  body: unknown,
): PublishUnpublishedProductBody {
  const parsed = publishUnpublishedProductBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

export const startProductExportBodySchema = z
  .object({
    source: z.enum(['published', 'unpublished']),
    mode: z.enum(['all', 'selected']),
    productIds: z
      .array(z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product id'))
      .max(
        MAX_EXPORT_SELECTED,
        `Too many products selected (max ${MAX_EXPORT_SELECTED}). Clear some and try again.`,
      )
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'selected' && (!data.productIds || data.productIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'productIds is required when mode is selected',
        path: ['productIds'],
      })
    }
  })

export type StartProductExportBody = z.infer<typeof startProductExportBodySchema>

export function parseStartProductExportBody(body: unknown): StartProductExportBody {
  const parsed = startProductExportBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request', 400)
  }
  return parsed.data
}

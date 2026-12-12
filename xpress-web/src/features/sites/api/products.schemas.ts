import { z } from 'zod'
import { paginationSchema } from './collections.schemas'

const productOptionSchema = z.object({
  slug: z.string(),
  title: z.string(),
  stock: z.number(),
  inStock: z.boolean(),
})

const customerRatingsSchema = z.object({
  avgRating: z.number(),
  totalReviews: z.number(),
  one: z.number(),
  two: z.number(),
  three: z.number(),
  four: z.number(),
  five: z.number(),
})

const imageOptionSchema = z.object({
  imageId: z.string(),
  fitMode: z.enum(['cover', 'fit']).optional(),
})

export const productMediaItemSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('image'),
    imageId: z.string().min(1),
    fitMode: z.enum(['cover', 'fit']).optional(),
  }),
  z.object({
    kind: z.literal('video'),
    videoId: z.string().min(1),
    fitMode: z.enum(['cover', 'fit']).optional(),
  }),
  z.object({
    kind: z.literal('youtube'),
    youtubeId: z.string().regex(/^[a-zA-Z0-9_-]{11}$/),
  }),
])

export type ProductMediaItem = z.infer<typeof productMediaItemSchema>

const weightAndDimensionsSchema = z.object({
  weight: z.number(),
  unit: z.enum(['kg', 'gm']),
})

export const productDetailSchema = z.object({
  _id: z.string(),
  name: z.string(),
  slug: z.string().optional(),
  images: z.array(z.string()).default([]),
  imageOptions: z.array(imageOptionSchema).optional(),
  media: z.array(productMediaItemSchema).optional(),
  price: z.number(),
  originalPrice: z.number().nullable().optional(),
  brand: z.string().optional(),
  productCode: z.string().optional(),
  description: z.string().optional(),
  features: z.array(z.string()).optional(),
  specifications: z.record(z.string(), z.string()).optional(),
  inStock: z.boolean(),
  stockCount: z.number().optional().default(0),
  hasProductOptions: z.boolean().optional(),
  productOptions: z.array(productOptionSchema).optional(),
  productOptionTitle: z.string().optional(),
  productSizeChartImageId: z.string().nullable().optional(),
  isDigital: z.boolean().optional(),
  isNew: z.boolean().optional(),
  isOnSale: z.boolean().optional(),
  isCustomisable: z.boolean().optional(),
  customisationRequired: z.boolean().optional(),
  customisationLabel: z.string().optional(),
  useProductTaxSettings: z.boolean().optional(),
  gstRate: z.number().optional(),
  hsnSacCode: z.string().optional(),
  priceIncludesTax: z.boolean().optional(),
  handlingFee: z
    .object({
      enabled: z.boolean(),
      amount: z.number().min(0),
      type: z.enum(['fixed', 'per_qty']),
      note: z.string().optional().default(''),
    })
    .optional(),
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
  useProductWarranty: z.boolean().optional(),
  warrantyPeriodDays: z.number().optional(),
  warrantyNote: z.string().optional(),
  useProductReturnPolicy: z.boolean().optional(),
  returnWindowDays: z.number().optional(),
  restrictPublish: z.boolean().optional(),
  restrictPublishReason: z.string().optional(),
  // Worker used to write NaN when reviews=0; JSON serializes that as null.
  rating: z.number().nullish().transform((v) => v ?? 0),
  reviews: z.number().optional(),
  customerRatings: customerRatingsSchema.optional(),
  totalViews: z.number().optional(),
  totalAddedToCart: z.number().optional(),
  totalPurchases: z.number().optional(),
})

export type ApiProductDetail = z.infer<typeof productDetailSchema>

export const storeProductSchema = productDetailSchema.pick({
  _id: true,
  name: true,
  price: true,
  images: true,
  inStock: true,
  stockCount: true,
  isDigital: true,
  hasProductOptions: true,
  productOptions: true,
  rating: true,
  reviews: true,
  totalViews: true,
  totalAddedToCart: true,
  totalPurchases: true,
})

export const productsListResponseSchema = z.object({
  products: z.array(storeProductSchema),
  unpublishedCount: z.number(),
  pagination: paginationSchema,
})

export type ProductsListResponse = z.infer<typeof productsListResponseSchema>

export const unpublishedProductsListResponseSchema = z.object({
  products: z.array(storeProductSchema),
  pagination: paginationSchema,
})

export type UnpublishedProductsListResponse = z.infer<
  typeof unpublishedProductsListResponseSchema
>

export const usedOptionTitlesResponseSchema = z.object({
  titles: z.array(z.string()),
})

export const publishProductResponseSchema = z.object({
  success: z.literal(true),
  message: z.string(),
  product: productDetailSchema,
})

export const productResponseSchema = z.object({
  product: productDetailSchema,
})

export const productMutationResponseSchema = z.object({
  success: z.literal(true),
  product: productDetailSchema,
})

const linkedOptionItemSchema = z.object({
  name: z.string(),
})

const linkedOptionSchema = z.object({
  optionId: z.string().optional(),
  label: z.string().optional(),
  showImageAndPrice: z.boolean().optional(),
  items: z.array(linkedOptionItemSchema).optional(),
})

const linkedMappingSchema = z.object({
  match: z.record(z.string(), z.string()).optional(),
  productId: z.string().nullable().optional(),
  slug: z.string().optional(),
  productTitle: z.string().optional(),
  productImageId: z.string().optional(),
  price: z.number().nullable().optional(),
})

export const linkedOptionsDocumentSchema = z.object({
  _id: z.string(),
  options: z.array(linkedOptionSchema).optional(),
  mappings: z.array(linkedMappingSchema).optional(),
})

export type LinkedOptionsDocument = z.infer<typeof linkedOptionsDocumentSchema>
export type LinkedOption = z.infer<typeof linkedOptionSchema>
export type LinkedMapping = z.infer<typeof linkedMappingSchema>

export const linkedOptionsResponseSchema = z.object({
  document: linkedOptionsDocumentSchema.nullable(),
  productVariantId: z.string().nullable(),
})

export const linkedOptionsMutationResponseSchema = z.object({
  success: z.literal(true),
  document: linkedOptionsDocumentSchema.nullable(),
})

const digitalAssetSchema = z.object({
  _id: z.string(),
  links: z.array(
    z.object({
      label: z.string(),
      url: z.string(),
    }),
  ),
})

export const digitalAssetsResponseSchema = z.object({
  assets: z.array(digitalAssetSchema),
})

export type UpdateProductStockPayload = {
  productId: string
  stockCount?: number
  inStock?: boolean
  unpublished?: boolean
  productOptions?: Array<{
    slug: string
    title: string
    stock: number
    inStock: boolean
  }>
}

export type PatchProductPayload = {
  productId: string
  price?: number
  originalPrice?: number | null
  unpublished?: boolean
}

export type UpdateLinkedOptionPayload = {
  linkedOptionsCollectionId: string
  optionId: string
  newOption: {
    label: string
    items: Array<{ name: string }>
    showImageAndPrice: boolean
  }
}

export type CreateProductPayload = {
  name: string
  price: number
  originalPrice: number | null
  brand: string
  productCode: string
  description: string
  images?: string[]
  imageOptions?: { imageId: string; fitMode: 'cover' | 'fit' }[]
  media: ProductMediaItem[]
  stockCount: number
  inStock: boolean
  isDigital: boolean
  minPurchaseQtyEnabled: boolean
  minPurchaseQty: number | null
  features: string[]
  specifications: Record<string, string>
  hasProductOptions: boolean
  productOptionTitle: string
  productOptions: Array<{
    slug: string
    title: string
    stock: number
    inStock: boolean
  }>
  isCustomisable: boolean
  customisationRequired: boolean
  customisationLabel: string
  useProductTaxSettings: boolean
  gstRate: number
  hsnSacCode: string
  priceIncludesTax: boolean
  handlingFee: {
    enabled: boolean
    amount: number
    type: 'fixed' | 'per_qty'
    note?: string
  }
  isNew: boolean
  isOnSale: boolean
  showStockOnStore: boolean
  disableProductReview?: boolean
  disablePublicReviewSubmissions?: boolean
  requireManualApprovalForPublicReviewSubmissions?: boolean
  whatsappEnquiryEnabled?: boolean
  disableCart?: boolean
  disablePrice?: boolean
  weightAndDimensions: { weight: number; unit: 'kg' | 'gm' } | null
  useProductWarranty: boolean
  warrantyPeriodDays: number
  warrantyNote: string
  useProductReturnPolicy: boolean
  returnWindowDays: number
}

export type UpdateProductPayload = Omit<CreateProductPayload, 'isDigital'> & {
  productId: string
  productSizeChartImageId?: string | null
  unpublished?: boolean
  unsetFields?: string[]
  syncSlugFromName?: boolean
}

export const saveDigitalAssetResponseSchema = z.object({
  success: z.literal(true),
  asset: digitalAssetSchema,
})

export const updateProductSlugResponseSchema = z.object({
  success: z.literal(true),
  slug: z.string(),
})

export const productDeleteBlockedOfferSchema = z.object({
  _id: z.string(),
  name: z.string(),
  type: z.string(),
})

export const deleteProductResponseSchema = z.discriminatedUnion('success', [
  z.object({
    success: z.literal(true),
    blockedByOffers: z.literal(false).optional(),
  }),
  z.object({
    success: z.literal(false),
    blockedByOffers: z.literal(true),
    offers: z.array(productDeleteBlockedOfferSchema),
  }),
])

export type ProductDeleteBlockedOffer = z.infer<typeof productDeleteBlockedOfferSchema>

export const unpublishProductResponseSchema = z.discriminatedUnion('success', [
  z.object({
    success: z.literal(true),
    blockedByOffers: z.literal(false).optional(),
    softDeleted: z.literal(true),
  }),
  z.object({
    success: z.literal(false),
    blockedByOffers: z.literal(true),
    offers: z.array(productDeleteBlockedOfferSchema),
  }),
])

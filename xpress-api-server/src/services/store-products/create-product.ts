import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../db'
import {
  parseCreateProductBody,
  serviceError,
} from './schemas'
import { assertProductVideosReady } from './assert-product-videos'
import { normalizeProductMediaFields } from './product-media'
import { findOtherProductWithCode } from './product-code'
import { uniqueSlugForName } from './slug-utils'
import { enqueueSyncProductBrands } from './sync-product-brands'

const PRODUCTS = 'products'
const SITES = 'sites'
const STORE_SETTINGS = 'store-settings'

export async function createProduct(siteId: string, body: unknown) {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  const input = parseCreateProductBody(body)
  const name = input.name.trim()
  const db = getDb()
  const collection = db.collection(PRODUCTS)

  const storeSettings = await db.collection(STORE_SETTINGS).findOne(
    { siteId },
    { projection: { 'tradePolicies.disableCartGlobally': 1, 'tradePolicies.disablePriceGlobally': 1 } },
  )
  const hideProductPriceGlobally =
    storeSettings?.tradePolicies?.disableCartGlobally === true &&
    storeSettings?.tradePolicies?.disablePriceGlobally === true

  const trimmedProductCode = input.productCode?.trim() ?? ''
  if (trimmedProductCode) {
    const existingWithCode = await findOtherProductWithCode(siteId, trimmedProductCode)
    if (existingWithCode) {
      throw serviceError(
        'This product code is already used by another product in this store.',
        400,
      )
    }
  }

  const slug = await uniqueSlugForName(siteId, name)
  const isDigitalProduct = input.isDigital === true
  const now = moment().utc().toDate()
  const mediaFields = normalizeProductMediaFields({
    media: input.media,
    images: input.images,
    imageOptions: input.imageOptions,
  })
  await assertProductVideosReady(siteId, mediaFields.media)

  const productData: Record<string, unknown> = {
    siteId,
    name,
    productCode: trimmedProductCode,
    description: input.description?.trim() ?? '',
    price: input.price,
    originalPrice: input.originalPrice ?? null,
    brand: input.brand?.trim() ?? '',
    images: mediaFields.images,
    imageOptions: mediaFields.imageOptions,
    media: mediaFields.media,
    slug,
    inStock: isDigitalProduct ? false : (input.inStock ?? true),
    stockCount: isDigitalProduct ? 0 : (input.stockCount ?? 0),
    features: input.features ?? [],
    specifications: input.specifications ?? {},
    colors: [],
    sizes: [],
    isNew: input.isNew ?? false,
    isOnSale: input.isOnSale ?? false,
    isFeatured: false,
    isDigital: isDigitalProduct,
    featureSortIndex: 0,
    gstRate: input.gstRate ?? 0,
    hsnSacCode: input.hsnSacCode ?? '',
    priceIncludesTax: input.priceIncludesTax ?? false,
    returnWindowDays: isDigitalProduct ? 0 : (input.returnWindowDays ?? 0),
    warrantyPeriodDays: isDigitalProduct ? 0 : (input.warrantyPeriodDays ?? 0),
    warrantyNote: isDigitalProduct ? '' : (input.warrantyNote ?? ''),
    useProductTaxSettings: input.useProductTaxSettings ?? false,
    handlingFee: input.handlingFee ?? { enabled: false, amount: 0, type: 'fixed', note: '' },
    useProductReturnPolicy: isDigitalProduct ? false : (input.useProductReturnPolicy ?? false),
    useProductWarranty: isDigitalProduct ? false : (input.useProductWarranty ?? false),
    isCustomisable: isDigitalProduct ? false : (input.isCustomisable ?? false),
    customisationRequired: isDigitalProduct ? false : (input.customisationRequired ?? false),
    customisationLabel: input.customisationLabel ?? '',
    productOptions: isDigitalProduct ? [] : (input.productOptions ?? []),
    hasProductOptions: isDigitalProduct ? false : (input.hasProductOptions ?? false),
    productOptionTitle: input.productOptionTitle ?? '',
    productSizeChartImageId: null,
    weightAndDimensions: isDigitalProduct ? null : (input.weightAndDimensions ?? null),
    minPurchaseQtyEnabled: isDigitalProduct ? false : (input.minPurchaseQtyEnabled ?? false),
    minPurchaseQty: isDigitalProduct ? null : (input.minPurchaseQty ?? null),
    showStockOnStore: isDigitalProduct ? false : (input.showStockOnStore ?? false),
    hideProductPriceGlobally,
    rating: 0,
    reviews: 0,
    createdAt: now,
    updatedAt: now,
    customerRatings: {
      avgRating: 0,
      totalReviews: 0,
      one: 0,
      two: 0,
      three: 0,
      four: 0,
      five: 0,
    },
    totalViews: 0,
    totalAddedToCart: 0,
    totalPurchases: 0,
  }

  // Omit unset overrides so new products inherit store trade policies (Default).
  if (input.disableProductReview !== undefined) {
    productData.disableProductReview = input.disableProductReview
  }
  if (input.disablePublicReviewSubmissions !== undefined) {
    productData.disablePublicReviewSubmissions = input.disablePublicReviewSubmissions
  }
  if (input.requireManualApprovalForPublicReviewSubmissions !== undefined) {
    productData.requireManualApprovalForPublicReviewSubmissions =
      input.requireManualApprovalForPublicReviewSubmissions
  }
  if (input.whatsappEnquiryEnabled !== undefined) {
    productData.whatsappEnquiryEnabled = input.whatsappEnquiryEnabled
  }
  if (input.disableCart !== undefined) {
    productData.disableCart = input.disableCart
  }
  if (input.disablePrice !== undefined) {
    productData.disablePrice = input.disablePrice
  }

  const { insertedId } = await collection.insertOne(productData)

  await db.collection(SITES).updateOne(
    { _id: new ObjectId(siteId) },
    { $set: { ecommerceEnabled: true } },
  )

  await enqueueSyncProductBrands(siteId)

  return { ...productData, _id: insertedId }
}

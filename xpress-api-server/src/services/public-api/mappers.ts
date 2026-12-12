import { publicAssetUrl } from '../../lib/storage/config'
import { resolveProductMediaFromDoc } from '../store-products/product-media'

/**
 * Public API response shapes. These are a contract with outside developers: add fields freely,
 * but never rename or remove one without a new API version. Internal document fields stay out.
 */

type Doc = Record<string, any>

const str = (value: unknown): string => (typeof value === 'string' ? value : '')
const strOrNull = (value: unknown): string | null =>
  typeof value === 'string' && value !== '' ? value : null
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const numOrNull = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null
const iso = (value: unknown): string | null => {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string' && value !== '') {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
  }
  return null
}

/** CDN URL for a site asset id; `defl-` ids live in the shared default-images folder. */
export function siteAssetUrl(siteId: string, assetId: unknown): string | null {
  if (typeof assetId !== 'string' || assetId === '') return null
  if (/^https?:\/\//i.test(assetId)) return assetId
  if (assetId.startsWith('defl-')) {
    return publicAssetUrl(`default-images/${assetId.replace(/^defl-/, '')}`)
  }
  return publicAssetUrl(`${siteId}/${assetId}`)
}

export type PublicMedia =
  | { type: 'image'; url: string }
  | { type: 'video'; url: string; thumbnailUrl: string }
  | { type: 'youtube'; youtubeId: string; url: string }

function productMedia(siteId: string, doc: Doc): PublicMedia[] {
  const media: PublicMedia[] = []
  for (const item of resolveProductMediaFromDoc(doc)) {
    if (item.kind === 'image') {
      const url = siteAssetUrl(siteId, item.imageId)
      if (url) media.push({ type: 'image', url })
    } else if (item.kind === 'video') {
      media.push({
        type: 'video',
        url: publicAssetUrl(`${siteId}/videos/${item.videoId}/480.mp4`),
        thumbnailUrl: publicAssetUrl(`${siteId}/videos/${item.videoId}/thumb.jpg`),
      })
    } else if (item.kind === 'youtube') {
      media.push({
        type: 'youtube',
        youtubeId: item.youtubeId,
        url: `https://www.youtube.com/watch?v=${item.youtubeId}`,
      })
    }
  }
  return media
}

export function toPublicProduct(doc: Doc, currency: string) {
  const siteId = str(doc.siteId)
  const options = Array.isArray(doc.productOptions) ? doc.productOptions : []
  const hasOptions = doc.hasProductOptions === true && options.length > 0
  const ratings = doc.customerRatings ?? {}

  return {
    id: String(doc._id),
    name: str(doc.name),
    slug: str(doc.slug),
    description: str(doc.description),
    sku: str(doc.productCode),
    brand: str(doc.brand),
    price: num(doc.price),
    compareAtPrice: numOrNull(doc.originalPrice),
    currency,
    inStock: doc.inStock === true,
    stockCount: numOrNull(doc.stockCount),
    isDigital: doc.isDigital === true,
    media: productMedia(siteId, doc),
    options: hasOptions
      ? {
          title: str(doc.productOptionTitle),
          values: options.map((option: Doc) => ({
            slug: str(option.slug),
            title: str(option.title),
            inStock: option.inStock !== false,
            stockCount: numOrNull(option.stock),
          })),
        }
      : null,
    // Product-level tax applies only when the product overrides the store's tax settings.
    tax:
      doc.useProductTaxSettings === true
        ? {
            rate: numOrNull(doc.gstRate),
            hsnSacCode: strOrNull(doc.hsnSacCode),
            priceIncludesTax: doc.priceIncludesTax !== false,
          }
        : null,
    categoryIds: Array.isArray(doc.linkedCategories)
      ? doc.linkedCategories
          .map((link: Doc) => str(link?.categoryId))
          .filter((id: string) => id !== '')
      : [],
    rating: {
      average: num(ratings.avgRating ?? doc.rating),
      count: num(ratings.totalReviews ?? doc.reviews),
    },
    isFeatured: doc.isFeatured === true,
    createdAt: iso(doc.createdAt),
    updatedAt: iso(doc.updatedAt),
  }
}

export function toPublicCategory(doc: Doc) {
  return {
    id: String(doc._id),
    title: str(doc.title),
    subtitle: str(doc.subtitle),
    slug: str(doc.slug),
    imageUrl: siteAssetUrl(str(doc.siteId), doc.bannerImage),
    productCount: num(doc.productCount),
    isFeatured: doc.isFeatured === true,
    createdAt: iso(doc.createdAt),
    updatedAt: iso(doc.updatedAt),
  }
}

const OPTION_INTERNAL_KEYS = new Set(['optionSlug', 'customisation'])

function orderItem(siteId: string, item: Doc) {
  const extras: Doc = item.extras && typeof item.extras === 'object' ? item.extras : {}
  const optionSlug = strOrNull(extras.optionSlug)
  // The chosen option's label is stored under the option title, e.g. { Size: 'M' }.
  const labelEntry = Object.entries(extras).find(
    ([key, value]) => !OPTION_INTERNAL_KEYS.has(key) && typeof value === 'string',
  )
  const quantity = num(item.quantity)
  const unitPrice = num(item.unitPrice ?? (quantity > 0 ? num(item.price) / quantity : 0))

  return {
    productId: str(item.productId),
    name: str(item.name),
    sku: strOrNull(item.normalizedProduct?.productCode),
    quantity,
    unitPrice,
    /** Whether unitPrice already includes tax; lineTotal always does. */
    priceIncludesTax: item.taxInclusivePrice === true,
    lineTotal: num(item.finalPriceAfterTax ?? item.price),
    taxAmount: num(item.taxAmount),
    taxRate: numOrNull(item.gstRate),
    hsnSacCode: strOrNull(item.hsnSacCode),
    option:
      optionSlug && optionSlug !== 'default'
        ? { slug: optionSlug, title: labelEntry?.[0] ?? null, value: (labelEntry?.[1] as string) ?? null }
        : null,
    customisation: strOrNull(extras.customisation),
    isDigital: item.isDigital === true,
    imageUrl: siteAssetUrl(siteId, item.image),
  }
}

export function toPublicOrder(doc: Doc, currency: string) {
  const siteId = str(doc.siteId)
  const customer: Doc = doc.customerInfo ?? {}
  const address: Doc | null = doc.deliveryAddress ?? null
  const payment: Doc = doc.paymentMethod ?? {}
  const pricing: Doc = doc.pricing ?? {}

  return {
    id: String(doc._id),
    orderNumber: str(doc.orderNumber),
    status: str(doc.status),
    paymentStatus: str(doc.paymentStatus),
    currency,
    customer: {
      name: str(customer.name),
      email: strOrNull(customer.email),
      phone: strOrNull(customer.phone),
    },
    deliveryAddress: address
      ? {
          name: str(address.name),
          address: str(address.address),
          city: str(address.city),
          state: str(address.state),
          country: str(address.country),
          postalCode: str(address.pinCode),
          phone: strOrNull(address.phone),
        }
      : null,
    payment: {
      method: strOrNull(payment.type),
      name: strOrNull(payment.name),
      transactionId: strOrNull(payment.transactionId),
    },
    items: Array.isArray(doc.items) ? doc.items.map((item: Doc) => orderItem(siteId, item)) : [],
    pricing: {
      subtotal: num(pricing.subtotal),
      discount: num(pricing.discount),
      couponCode: strOrNull(pricing.couponCode),
      deliveryFee: num(pricing.deliveryFee ?? pricing.shipping),
      handlingFee: num(pricing.handlingFee),
      paymentFee: num(pricing.paymentFee),
      tax: num(pricing.totalTax ?? pricing.tax),
      total: num(pricing.totalWithTax ?? pricing.total),
      payableOnline: num(pricing.amountDueNow),
      payableOnDelivery: num(pricing.payOnDeliveryAmount),
    },
    tracking:
      strOrNull(doc.shippingSettings?.courier) || strOrNull(doc.shippingSettings?.trackingId)
        ? {
            courier: strOrNull(doc.shippingSettings?.courier),
            trackingId: strOrNull(doc.shippingSettings?.trackingId),
          }
        : null,
    customerNote: strOrNull(doc.customerNote),
    cancellation:
      doc.requestedCancellation === true || doc.status === 'cancelled'
        ? {
            requested: doc.requestedCancellation === true,
            reason: strOrNull(doc.cancellationReason),
            requestedAt: iso(doc.cancellationRequestedAt),
            cancelledAt: iso(doc.cancelledAt),
          }
        : null,
    placedAt: iso(doc.orderDate ?? doc.createdAt),
    confirmedAt: iso(doc.confirmedDate),
    shippedAt: iso(doc.shippedDate),
    deliveredAt: iso(doc.deliveredDate),
    createdAt: iso(doc.createdAt),
    updatedAt: iso(doc.updatedAt),
  }
}

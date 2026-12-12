import { getPublicAssetBaseUrl } from '@/lib/get-public-asset-base-url'

export const STORE_GROUP_SUBTITLE_MAX = 300
export const COLLECTION_SUBTITLE_MAX = STORE_GROUP_SUBTITLE_MAX

export type StoreCollection = {
  _id: string
  title: string
  subtitle: string
  bannerImage: string
  productCount: number
  slug?: string
  createdAt: string
  updatedAt: string
}

export type CollectionProduct = {
  _id: string
  name: string
  description?: string
  price: number
  images: string[]
  inStock?: boolean
  stockCount?: number
}

export type CreateCollectionPayload = {
  title: string
  subtitle?: string
  bannerImage?: string | null
}

export type UpdateCollectionPayload = CreateCollectionPayload

/** CDN URL for site assets (file ids). Handles `defl-` default-image prefix. */
export const getSiteAssetUrl = (
  siteId: string | null | undefined,
  assetId: string | null | undefined,
): string => {
  if (!siteId || !assetId) return ''
  let resolvedSiteId = siteId
  let resolvedAssetId = assetId
  if (String(assetId).startsWith('defl-')) {
    resolvedSiteId = 'default-images'
    resolvedAssetId = assetId.replace(/^defl-/, '')
  }
  return `${getPublicAssetBaseUrl()}/${resolvedSiteId}/${resolvedAssetId}`
}

/** CDN URL for review images stored at `reviews/{siteId}/{fileId}`. */
export const getReviewImageUrl = (path: string | null | undefined): string => {
  if (!path) return ''
  return `${getPublicAssetBaseUrl()}/${path}`
}

export const formatProductCountLabel = (count: number, singular = 'product') =>
  `${count} ${count === 1 ? singular : `${singular}s`}`

export const formatProductStockSuffix = (
  product: Pick<CollectionProduct, 'inStock' | 'stockCount'>,
): string | null => {
  if (product.inStock === false) return 'Out of stock'
  if (product.stockCount != null) return `${product.stockCount} in stock`
  return null
}

export const formatProductPrice = (price: number, currencySymbol: string) =>
  `${currencySymbol}${Number(price).toLocaleString('en-IN', {
    maximumFractionDigits: 0,
  })}`

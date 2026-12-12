import { getSiteAssetUrl } from './collections'

export type StockFilter = 'all' | 'inStock' | 'outOfStock' | 'unavailable'

export type StoreProduct = {
  _id: string
  name: string
  price: number
  images: string[]
  inStock: boolean
  stockCount?: number
  isDigital?: boolean
  hasProductOptions?: boolean
  productOptions?: Array<{
    slug: string
    title: string
    stock: number
    inStock: boolean
  }>
  rating?: number
  reviews?: number
  totalViews?: number
  totalAddedToCart?: number
  totalPurchases?: number
}

export const STOCK_FILTERS: { key: StockFilter; label: string }[] = [
  { key: 'all', label: 'All products' },
  { key: 'inStock', label: 'In stock' },
  { key: 'outOfStock', label: 'Out of stock' },
  { key: 'unavailable', label: 'Unavailable' },
]

export const PRODUCTS_PAGE_SIZE = 20

export function isStockFilter(value: string): value is StockFilter {
  return STOCK_FILTERS.some((f) => f.key === value)
}

export function getStockFilterLabel(filter: StockFilter): string {
  return STOCK_FILTERS.find((f) => f.key === filter)!.label
}

export function getProductThumbnailUrl(
  siteId: string,
  product: Pick<StoreProduct, 'images'>,
): string {
  return getSiteAssetUrl(siteId, product.images[0])
}

export function discountPercentOff(
  price: number,
  originalPrice: number | null | undefined,
): number {
  if (!originalPrice || originalPrice <= price) return 0
  return Math.round(((originalPrice - price) / originalPrice) * 100)
}

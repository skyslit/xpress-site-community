import { client } from '@/lib/http/client'

export type OfferType = 'combo' | 'buy_get'

export type OfferProductLine = {
  productId: string
  name: string
  price: number
  originalPrice: number
  image?: string | null
  inStock: boolean
  deleted: boolean
  gstRate?: number
  taxInclusive?: boolean
  taxAmount?: number
  payablePrice?: number
  originalTaxAmount?: number
  payableOriginalPrice?: number
  /** Kept amount in combo basis (same as comboPrice / comboPriceIncludesTax). */
  comboLinePrice: number
}

export function offerProductLineStatusLabel(
  line: Pick<OfferProductLine, 'deleted' | 'inStock'>,
): string | null {
  if (line.deleted) return 'Deleted'
  if (!line.inStock) return 'Out of stock'
  return null
}

/** Card status when products block the combo. Prefers deleted over out of stock. */
export function offerProductsUnavailableLabel(
  offer: Pick<StoreOffer, 'products'>,
): string | null {
  for (const line of offer.products) {
    if (line.deleted) return 'Product deleted'
    if (!line.inStock) return 'Out of stock'
  }
  return null
}

export function offerProductsAllAvailable(
  offer: Pick<StoreOffer, 'products'>,
): boolean {
  return offerProductsUnavailableLabel(offer) == null
}

export type StoreOffer = {
  _id: string
  siteId?: string
  type: OfferType
  name: string
  products: OfferProductLine[]
  totalPrice: number
  totalOriginalPrice: number
  comboPrice: number
  comboPriceIncludesTax?: boolean
  maxQuantityPerOrder?: number | null
  maxOrderQuantity?: number | null
  unitsSold?: number
  ordersCount?: number
  discountAmount: number
  enabled?: boolean
  showEndCountdown?: boolean
  startsAt?: string | null
  endsAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export type OfferListPagination = {
  currentPage: number
  totalPages: number
  totalCount: number
  hasNextPage: boolean
  hasPrevPage: boolean
}

export type OfferProductDetail = {
  _id: string
  name: string
  price: number
  originalPrice: number | null
  images: string[]
  gstRate?: number
  taxInclusive?: boolean
  taxAmount?: number
  payablePrice?: number
  originalTaxAmount?: number
  payableOriginalPrice?: number
}

export type OfferWritePayload = {
  type: 'combo'
  name: string
  productIds: string[]
  comboPrice: number
  comboPriceIncludesTax: boolean
  productLinePrices: Array<{ productId: string; comboLinePrice: number }>
  maxQuantityPerOrder: number | null
  maxOrderQuantity: number | null
  enabled: boolean
  showEndCountdown: boolean
  startsAt: string | null
  endsAt: string | null
}

export type ProductComboOfferRow = {
  _id: string
  name: string
  comboPrice: number
  productNames: string[]
  startsAt: string | null
  isUpcoming: boolean
  isFeatured: boolean
  sortIndex: number | null
}

export const listStoreOffersForProduct = async (
  siteId: string,
  productId: string,
  includeUpcoming = true,
): Promise<ProductComboOfferRow[]> => {
  const { data } = await client.get('/sites/v1/store/offers/for-product', {
    params: {
      siteId,
      productId,
      ...(includeUpcoming ? { includeUpcoming: '1' } : {}),
    },
  })
  const list = (data as { offers?: Array<Record<string, unknown>> })?.offers
  if (!Array.isArray(list)) return []
  return list.map((offer) => ({
    _id: String(offer._id ?? ''),
    name: typeof offer.name === 'string' ? offer.name : 'Offer',
    comboPrice:
      typeof offer.comboPrice === 'number' && Number.isFinite(offer.comboPrice)
        ? offer.comboPrice
        : 0,
    productNames: Array.isArray(offer.products)
      ? offer.products
          .map((product) =>
            product &&
            typeof product === 'object' &&
            typeof (product as { name?: unknown }).name === 'string'
              ? (product as { name: string }).name.trim()
              : '',
          )
          .filter(Boolean)
      : [],
    startsAt: typeof offer.startsAt === 'string' ? offer.startsAt : null,
    isUpcoming: offer.isUpcoming === true,
    isFeatured: offer.isFeatured === true,
    sortIndex:
      typeof offer.sortIndex === 'number' && Number.isFinite(offer.sortIndex)
        ? offer.sortIndex
        : null,
  }))
}

export const listStoreOffers = async (
  siteId: string,
  page: number,
  limit: number,
  search: string,
  type?: OfferType,
) => {
  const { data } = await client.get('/sites/v1/store/offers', {
    params: {
      siteId,
      page,
      limit,
      ...(type ? { type } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
    },
  })
  const body = data as { offers?: StoreOffer[]; pagination?: OfferListPagination }
  return {
    offers: body.offers ?? [],
    pagination: body.pagination,
  }
}

export const getStoreOffer = async (siteId: string, offerId: string) => {
  const { data } = await client.get(`/sites/v1/store/offers/${offerId}`, {
    params: { siteId },
  })
  return (data as { offer: StoreOffer }).offer
}

export const createStoreOffer = async (siteId: string, offer: OfferWritePayload) => {
  const { data } = await client.post(
    '/sites/v1/store/offers',
    { offer },
    { params: { siteId } },
  )
  return (data as { offer: StoreOffer }).offer
}

export const updateStoreOffer = async (
  siteId: string,
  offerId: string,
  offer: OfferWritePayload,
) => {
  const { data } = await client.patch(
    `/sites/v1/store/offers/${offerId}`,
    { offer },
    { params: { siteId } },
  )
  return (data as { offer: StoreOffer }).offer
}

export const setStoreOfferStatus = async (
  siteId: string,
  offerId: string,
  enabled: boolean,
) => {
  const { data } = await client.patch(
    `/sites/v1/store/offers/${offerId}/status`,
    { enabled },
    { params: { siteId } },
  )
  return (data as { offer: StoreOffer }).offer
}

export const deleteStoreOffer = async (siteId: string, offerId: string) => {
  await client.delete(`/sites/v1/store/offers/${offerId}`, {
    params: { siteId },
  })
}

export const fetchOfferProductsByIds = async (
  siteId: string,
  ids: string[],
): Promise<OfferProductDetail[]> => {
  if (ids.length === 0) return []
  const { data } = await client.post(
    '/sites/v1/store/products/by-ids',
    { productIds: ids.map(String) },
    { params: { siteId } },
  )
  const list = (data as { products?: OfferProductDetail[] })?.products
  return Array.isArray(list) ? list : []
}

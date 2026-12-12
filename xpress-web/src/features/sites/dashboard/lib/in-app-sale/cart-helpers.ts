import type { InAppSaleCart, InAppSaleCartItem } from '@/features/sites/api/in-app-sale.types'
import type { InAppSaleProduct } from '@/features/sites/lib/in-app-sale/in-app-sale-product'
import {
  buildCartLineKey,
  getProductPurchaseLines,
  getPurchaseLineBaseKey,
  parseCartLineKey,
} from './product-stock'

export function buildItemExtras(
  product: InAppSaleProduct,
  optionSlug: string | null,
  optionTitle: string | null,
  customisation?: string | null,
): Record<string, string> {
  const extras: Record<string, string> = {}

  if (optionSlug) {
    extras.optionSlug = optionSlug
    const titleKey = product.productOptionTitle || 'Option'
    if (optionTitle) {
      extras[titleKey] = optionTitle
    }
  }

  const trimmedCustomisation = customisation?.trim()
  if (trimmedCustomisation) {
    extras.customisation = trimmedCustomisation
  }

  return extras
}

export function extrasMatch(
  a: Record<string, unknown> | undefined,
  b: Record<string, unknown> | undefined,
): boolean {
  return JSON.stringify(a || {}) === JSON.stringify(b || {})
}

export function findCartItem(
  cart: InAppSaleCart | null | undefined,
  productId: string,
  extras: Record<string, string>,
): InAppSaleCartItem | undefined {
  return cart?.items?.find(
    (item) => item.productId === productId && extrasMatch(item.extras, extras),
  )
}

export function cartItemsToQuantities(items: InAppSaleCartItem[] | undefined): Record<string, number> {
  const quantities: Record<string, number> = {}
  ;(items || []).forEach((item) => {
    const lineKey = buildCartLineKey(
      item.productId,
      item.extras?.optionSlug,
      item.extras?.customisation,
    )
    quantities[lineKey] = item.quantity
  })
  return quantities
}

export function cartItemsToCustomPrices(
  items: InAppSaleCartItem[] | undefined,
): Record<string, number> {
  const customPrices: Record<string, number> = {}
  ;(items || []).forEach((item) => {
    if (item.customPrice == null) return
    const lineKey = buildCartLineKey(item.productId, item.extras?.optionSlug)
    customPrices[lineKey] = item.customPrice
  })
  return customPrices
}

export function getCartItemLineKey(item: InAppSaleCartItem): string {
  return buildCartLineKey(item.productId, item.extras?.optionSlug, item.extras?.customisation)
}

export function getItemVariantLabel(item: InAppSaleCartItem): string | null {
  const extras = item.extras
  if (!extras) return null
  const title = extras.optionTitle ?? extras.Option
  if (title) return String(title)
  const entries = Object.entries(extras).filter(
    ([key]) => key !== 'optionSlug' && key !== 'customisation',
  )
  if (entries.length === 0) return null
  return entries.map(([k, v]) => `${k}: ${v}`).join(' · ')
}

export function isDigitalCartItemOutOfStock(item: InAppSaleCartItem): boolean {
  return item.normalizedProduct?.isDigital === true && item.normalizedProduct.inStock !== true
}

export function hasCustomerAddress(
  address: InAppSaleCart['customerAddress'] | undefined,
): boolean {
  return Boolean(address?.name?.trim())
}

export function getExtrasForLineKey(
  cart: InAppSaleCart | null | undefined,
  lineKey: string,
  findProduct: (productId: string) => InAppSaleProduct | undefined,
): { productId: string; extras: Record<string, string> } | null {
  const existingItem = cart?.items?.find((item) => {
    const itemLineKey = buildCartLineKey(
      item.productId,
      item.extras?.optionSlug,
      item.extras?.customisation,
    )
    return itemLineKey === lineKey
  })

  if (existingItem) {
    return {
      productId: existingItem.productId,
      extras: existingItem.extras,
    }
  }

  const { productId, customisation } = parseCartLineKey(lineKey)
  const product = findProduct(productId)
  if (!product) return null

  const resolvedLine = getProductPurchaseLines(product).find(
    (entry) => entry.lineKey === getPurchaseLineBaseKey(lineKey),
  )
  if (!resolvedLine) return null

  return {
    productId,
    extras: buildItemExtras(
      product,
      resolvedLine.optionSlug,
      resolvedLine.optionTitle,
      customisation,
    ),
  }
}

import type { InAppSaleProduct } from '@/features/sites/lib/in-app-sale/in-app-sale-product'

export const UNCATEGORISED_CATEGORY_ID = '__UNCATEGORISED__'

export type ProductPurchaseLine = {
  lineKey: string
  productId: string
  optionSlug: string | null
  optionTitle: string | null
  maxStock: number
  isOutOfStock: boolean
}

const CUSTOMISATION_LINE_KEY_SEPARATOR = '::c::'
const UNLIMITED_DIGITAL_STOCK = 999999

export function buildCartLineKey(
  productId: string,
  optionSlug?: string | null,
  customisation?: string | null,
): string {
  const baseKey = `${productId}::${optionSlug || ''}`
  const trimmedCustomisation = customisation?.trim()
  if (!trimmedCustomisation) return baseKey
  return `${baseKey}${CUSTOMISATION_LINE_KEY_SEPARATOR}${encodeURIComponent(trimmedCustomisation)}`
}

export function parseCartLineKey(lineKey: string): {
  productId: string
  optionSlug: string | null
  customisation: string | null
} {
  const customisationIndex = lineKey.indexOf(CUSTOMISATION_LINE_KEY_SEPARATOR)
  const keyPart =
    customisationIndex >= 0 ? lineKey.slice(0, customisationIndex) : lineKey
  const customisation =
    customisationIndex >= 0
      ? decodeURIComponent(lineKey.slice(customisationIndex + CUSTOMISATION_LINE_KEY_SEPARATOR.length))
      : null
  const [productId, optionSlug = ''] = keyPart.split('::')
  return { productId, optionSlug: optionSlug || null, customisation }
}

export function getPurchaseLineBaseKey(lineKey: string): string {
  const { productId, optionSlug } = parseCartLineKey(lineKey)
  return buildCartLineKey(productId, optionSlug)
}

export function getSelectedQuantityForBaseLine(
  baseLineKey: string,
  selectedQuantities: Record<string, number>,
): number {
  return Object.entries(selectedQuantities).reduce((sum, [lineKey, quantity]) => {
    if (getPurchaseLineBaseKey(lineKey) !== baseLineKey || quantity <= 0) return sum
    return sum + quantity
  }, 0)
}

export function productRequiresCustomisation(product: InAppSaleProduct): boolean {
  return Boolean(product.isCustomisable && product.customisationRequired)
}

export function productSupportsCustomisation(product: InAppSaleProduct): boolean {
  return Boolean(product.isCustomisable)
}

export function getProductCustomisationLabel(product: InAppSaleProduct): string {
  return product.customisationLabel?.trim() || 'Customization Details'
}

export function getRemainingStock(maxStock: number, selectedQuantity: number): number {
  return Math.max(0, maxStock - selectedQuantity)
}

export function formatRemainingStockLabel(remaining: number): string {
  if (remaining <= 0) return 'Out of stock'
  if (remaining === 1) return '1 left'
  return `${remaining} left`
}

export function isUnlimitedStock(maxStock: number): boolean {
  return maxStock >= UNLIMITED_DIGITAL_STOCK
}

export function productHasVisibleOptions(product: InAppSaleProduct): boolean {
  return Boolean(product.hasProductOptions && (product.productOptions?.length ?? 0) > 1)
}

function getOptionStock(option: { inStock: boolean; stock: number }): number {
  if (!option.inStock) return 0
  return Math.max(0, option.stock)
}

export function getProductPurchaseLines(product: InAppSaleProduct): ProductPurchaseLine[] {
  const options = product.productOptions || []
  const hasMultipleOptions = productHasVisibleOptions(product)

  if (product.isDigital) {
    return [
      {
        lineKey: buildCartLineKey(product._id),
        productId: product._id,
        optionSlug: null,
        optionTitle: null,
        maxStock: product.inStock ? UNLIMITED_DIGITAL_STOCK : 0,
        isOutOfStock: !product.inStock,
      },
    ]
  }

  if (hasMultipleOptions) {
    return options.map((option) => {
      const maxStock = getOptionStock(option)
      return {
        lineKey: buildCartLineKey(product._id, option.slug),
        productId: product._id,
        optionSlug: option.slug,
        optionTitle: option.title || option.slug,
        maxStock,
        isOutOfStock: maxStock <= 0,
      }
    })
  }

  if (options.length > 0) {
    const option = options[0]
    const maxStock = getOptionStock(option)
    return [
      {
        lineKey: buildCartLineKey(product._id, option.slug),
        productId: product._id,
        optionSlug: option.slug,
        optionTitle: option.title && option.title !== 'default' ? option.title : null,
        maxStock,
        isOutOfStock: maxStock <= 0,
      },
    ]
  }

  // When stockCount is 0 or absent, treat as unlimited — the server enforces real limits at add-time.
  const maxStock = product.inStock
    ? (product.stockCount ?? 0) > 0
      ? product.stockCount!
      : UNLIMITED_DIGITAL_STOCK
    : 0
  return [
    {
      lineKey: buildCartLineKey(product._id),
      productId: product._id,
      optionSlug: null,
      optionTitle: null,
      maxStock,
      isOutOfStock: maxStock <= 0,
    },
  ]
}

export function findLineKeyToDecrease(
  baseLineKey: string,
  selectedQuantities: Record<string, number>,
): string | null {
  const matchingKeys = Object.entries(selectedQuantities)
    .filter(([lineKey, quantity]) => quantity > 0 && getPurchaseLineBaseKey(lineKey) === baseLineKey)
    .map(([lineKey]) => lineKey)

  if (matchingKeys.length === 0) return null
  return matchingKeys[matchingKeys.length - 1]
}

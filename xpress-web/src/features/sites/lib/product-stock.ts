/** Minimal product shape for stock display / availability (root stockCount is unused). */
export type ProductStockSource = {
  isDigital?: boolean
  inStock: boolean
  stockCount?: number
  hasProductOptions?: boolean
  productOptions?: Array<{ stock: number; inStock?: boolean }>
}

/**
 * Same rules as mobile product details:
 * - hasProductOptions on → sum of all option stocks
 * - hasProductOptions off → first (default) option stock
 * Product always keeps a productOptions array; root stockCount is not the source of truth.
 */
export function getProductDisplayStock(product: ProductStockSource): number {
  const options = product.productOptions
  if (options && options.length > 0) {
    if (product.hasProductOptions) {
      return options.reduce((sum, opt) => sum + (opt.stock || 0), 0)
    }
    return options[0]?.stock || 0
  }
  // List payloads that omit options: do not use stockCount (always 0 on save).
  return 0
}

/**
 * Same rules as mobile product details:
 * - digital → !inStock
 * - hasProductOptions on → every option has zero stock
 * - hasProductOptions off → first (default) option stock is zero
 * Never use root stockCount (it is always saved as 0).
 */
export function isProductOutOfStock(product: ProductStockSource): boolean {
  if (product.isDigital) return !product.inStock

  const options = product.productOptions
  if (options && options.length > 0) {
    if (product.hasProductOptions) {
      return options.every((option) => !option.stock || option.stock === 0)
    }
    return !options[0]?.stock || options[0].stock === 0
  }

  // Options omitted from list payload only — trust root inStock, never stockCount.
  return !product.inStock
}

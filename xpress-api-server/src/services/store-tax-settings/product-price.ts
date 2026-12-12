import type { TaxSettings } from './schemas'

export type ProductTaxInput = {
  useProductTaxSettings?: unknown
  gstRate?: unknown
  priceIncludesTax?: unknown
}

export type ResolvedLineTax = {
  gstRate: number
  taxInclusive: boolean
  taxAmount: number
  payablePrice: number
  originalTaxAmount: number
  payableOriginalPrice: number
}

/** Matches cart `roundNumber` in xpress-renderer calculate-tax. */
export function roundMoney(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  return Number(amount.toFixed(2))
}

/** Matches cart `evalTax`: inclusive tax is extracted from the price, exclusive tax is added on top. */
export function gstTaxAmount(price: number, rate: number, inclusive: boolean): number {
  if (!Number.isFinite(price) || !Number.isFinite(rate) || rate <= 0) return 0
  if (inclusive) {
    const beforeTax = price / (1 + rate / 100)
    return roundMoney(price - beforeTax)
  }
  return roundMoney(price * (rate / 100))
}

export function resolveLineTax(
  catalogPrice: number,
  catalogOriginal: number,
  product: ProductTaxInput,
  settings: TaxSettings,
): ResolvedLineTax {
  let gstRate = 0
  let taxInclusive = false
  if (settings.gstEnabled) {
    gstRate = settings.defaultGstRate
    taxInclusive = settings.taxInclusive
    if (product.useProductTaxSettings === true) {
      if (typeof product.gstRate === 'number' && Number.isFinite(product.gstRate)) {
        gstRate = product.gstRate
      }
      if (typeof product.priceIncludesTax === 'boolean') {
        taxInclusive = product.priceIncludesTax
      }
    }
  }

  const taxAmount = gstTaxAmount(catalogPrice, gstRate, taxInclusive)
  const originalTaxAmount = gstTaxAmount(catalogOriginal, gstRate, taxInclusive)
  const payablePrice = taxInclusive || gstRate <= 0 ? roundMoney(catalogPrice) : roundMoney(catalogPrice + taxAmount)
  const payableOriginalPrice =
    taxInclusive || gstRate <= 0 ? roundMoney(catalogOriginal) : roundMoney(catalogOriginal + originalTaxAmount)

  return {
    gstRate: roundMoney(gstRate),
    taxInclusive,
    taxAmount,
    payablePrice,
    originalTaxAmount,
    payableOriginalPrice,
  }
}

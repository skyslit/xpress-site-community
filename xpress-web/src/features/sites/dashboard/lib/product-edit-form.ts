import type { ApiProductDetail, UpdateProductPayload } from '@/features/sites/api/products.schemas'
import { daysToWarrantyDisplay } from '@/features/sites/lib/trade-policies'
import type { ProductDigitalLink } from './product-detail'
import {
  createSpecRow,
  DEFAULT_CUSTOMISATION_LABEL,
  newProductFormToCreatePayload,
  PRODUCT_OVERRIDE_FIELDS,
  productOptionFromApi,
  resolveProductMedia,
  toTriState,
  type NewProductFormState,
  type ProductOption,
} from '@/features/sites/lib/new-product-form'

export type ProductEditFormState = NewProductFormState & {
  productId: string
  productSizeChartImageId: string | null
  digitalLinks: ProductDigitalLink[]
}

const gramsToDisplayWeight = (
  weightGrams: number,
  unit: 'kg' | 'gm',
): { weight: string; weightUnit: 'kg' | 'gm' } => {
  if (unit === 'kg') {
    const kg = weightGrams / 1000
    const formatted = Number.isInteger(kg) ? String(kg) : kg.toFixed(2).replace(/\.?0+$/, '')
    return { weight: formatted, weightUnit: 'kg' }
  }
  return { weight: String(weightGrams), weightUnit: 'gm' }
}

const getStockValue = (product: ApiProductDetail): string => {
  // Root stockCount is unused — stock lives on options; default/first option when options are off.
  if (product.productOptions?.length) {
    return String(product.productOptions[0]?.stock ?? 0)
  }
  return String(product.stockCount ?? 0)
}

export const apiProductToEditFormState = (
  product: ApiProductDetail,
  digitalLinks: ProductDigitalLink[],
): ProductEditFormState => {
  const isDigital = product.isDigital === true
  const hasOriginalPrice =
    product.originalPrice != null && product.originalPrice > 0

  const specifications = product.specifications
    ? Object.entries(product.specifications).map(([key, value]) => createSpecRow(key, value))
    : []

  const productOptions: ProductOption[] =
    product.hasProductOptions && product.productOptions?.length
      ? product.productOptions.map(productOptionFromApi)
      : []

  let weight = ''
  let weightUnit: 'kg' | 'gm' = 'kg'
  if (product.weightAndDimensions?.weight) {
    const display = gramsToDisplayWeight(
      product.weightAndDimensions.weight,
      product.weightAndDimensions.unit,
    )
    weight = display.weight
    weightUnit = display.weightUnit
  }

  const warrantyDisplay = daysToWarrantyDisplay(product.warrantyPeriodDays ?? 0)

  return {
    productId: product._id,
    media: resolveProductMedia(product),
    productSizeChartImageId: product.productSizeChartImageId ?? null,
    productName: product.name,
    price: String(product.price),
    originalPrice: hasOriginalPrice ? String(product.originalPrice) : '',
    showOriginalPrice: hasOriginalPrice,
    brand: product.brand ?? '',
    productCode: product.productCode ?? '',
    stock: getStockValue(product),
    minPurchaseQtyEnabled: product.minPurchaseQtyEnabled === true,
    minPurchaseQty:
      product.minPurchaseQtyEnabled && product.minPurchaseQty
        ? String(product.minPurchaseQty)
        : '',
    isDigital,
    description: product.description ?? '',
    features: product.features?.length ? [...product.features] : [],
    specifications,
    hasProductOptions: product.hasProductOptions === true,
    productOptionTitle: product.productOptionTitle ?? 'Size',
    productOptions,
    weight,
    weightUnit,
    isCustomisable: product.isCustomisable === true,
    customisationRequired: product.customisationRequired === true,
    customisationLabel:
      product.customisationLabel?.trim() || DEFAULT_CUSTOMISATION_LABEL,
    useProductTaxSettings: product.useProductTaxSettings === true,
    gstRate: product.gstRate ? String(product.gstRate) : '',
    hsnSacCode: product.hsnSacCode ?? '',
    priceIncludesTax: product.priceIncludesTax !== false,
    handlingFeeEnabled: product.handlingFee?.enabled === true,
    handlingFeeAmount: product.handlingFee?.enabled
      ? String(product.handlingFee.amount)
      : '',
    handlingFeeType: product.handlingFee?.type ?? 'fixed',
    handlingFeeNote: product.handlingFee?.enabled ? (product.handlingFee.note ?? '') : '',
    isNew: product.isNew === true,
    isOnSale: product.isOnSale === true,
    showStockOnStore: product.showStockOnStore === true,
    disableProductReview: toTriState(product.disableProductReview),
    disablePublicReviewSubmissions: toTriState(product.disablePublicReviewSubmissions),
    requireManualApprovalForPublicReviewSubmissions: toTriState(
      product.requireManualApprovalForPublicReviewSubmissions,
    ),
    whatsappEnquiryEnabled: toTriState(product.whatsappEnquiryEnabled),
    disableCart: toTriState(product.disableCart),
    disablePrice: toTriState(product.disablePrice),
    digitalLinks: digitalLinks.map((link) => ({ label: link.label, url: link.url })),
    useProductWarranty: product.useProductWarranty === true,
    warrantyPeriod: product.useProductWarranty ? warrantyDisplay.value : '',
    warrantyUnit: warrantyDisplay.unit,
    warrantyNote: product.warrantyNote ?? '',
    useProductReturnPolicy: product.useProductReturnPolicy === true,
    returnWindowDays:
      product.useProductReturnPolicy && product.returnWindowDays
        ? String(product.returnWindowDays)
        : '',
  }
}

export const digitalLinksToSavePayload = (
  links: ProductDigitalLink[],
): Array<{ label: string; url: string }> =>
  links
    .map((link) => ({ label: link.label.trim(), url: link.url.trim() }))
    .filter((link) => link.label && link.url)

const withoutIsDigital = (
  payload: ReturnType<typeof newProductFormToCreatePayload>,
): Omit<ReturnType<typeof newProductFormToCreatePayload>, 'isDigital'> => {
  const next: Partial<typeof payload> = { ...payload }
  delete next.isDigital
  return next as Omit<typeof payload, 'isDigital'>
}

export const slugifyProductName = (name: string): string =>
  name
    .trim()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

export const productEditFormToUpdatePayload = (
  form: ProductEditFormState,
  options?: { unpublished?: boolean; syncSlugFromName?: boolean },
): UpdateProductPayload => {
  const unsetFields = PRODUCT_OVERRIDE_FIELDS.filter((field) => form[field] === 'default')

  return {
    ...withoutIsDigital(newProductFormToCreatePayload(form)),
    productId: form.productId,
    productSizeChartImageId: form.productSizeChartImageId,
    ...(unsetFields.length > 0 ? { unsetFields } : {}),
    ...(options?.unpublished ? { unpublished: true } : {}),
    ...(options?.syncSlugFromName ? { syncSlugFromName: true } : {}),
  }
}

import type {
  CreateProductPayload,
  ProductMediaItem,
} from '@/features/sites/api/products.schemas'
import {
  MAX_RETURN_DAYS,
  MAX_WARRANTY_DAYS,
} from '@/features/sites/api/trade-policies.schemas'
import { discountPercentOff as numericDiscountPercentOff } from '@/features/sites/lib/products'
import {
  warrantyDisplayToDays,
  type WarrantyUnit,
  MAX_WARRANTY_YEARS,
} from '@/features/sites/lib/trade-policies'

export type ProductOption = {
  id: string
  slug: string
  title: string
  stock: number
  inStock: boolean
}

export type ProductOptionPayload = Omit<ProductOption, 'id'>

const createProductOptionId = (): string =>
  `option-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export type SpecRow = {
  id: string
  key: string
  value: string
}

export type ImageFitMode = 'cover' | 'fit'

export const DEFAULT_CUSTOMISATION_LABEL = 'What would you like to customise?'

export type TriStateValue = 'default' | 'true' | 'false'

export const PRODUCT_OVERRIDE_FIELDS = [
  'disableProductReview',
  'disablePublicReviewSubmissions',
  'requireManualApprovalForPublicReviewSubmissions',
  'whatsappEnquiryEnabled',
  'disableCart',
  'disablePrice',
] as const

export const toTriState = (value: boolean | undefined): TriStateValue =>
  value === true ? 'true' : value === false ? 'false' : 'default'

export type NewProductFormState = {
  /** Ordered mixed gallery (images + videos). */
  media: ProductMediaItem[]
  productName: string
  price: string
  originalPrice: string
  showOriginalPrice: boolean
  brand: string
  productCode: string
  stock: string
  minPurchaseQtyEnabled: boolean
  minPurchaseQty: string
  isDigital: boolean
  description: string
  features: string[]
  specifications: SpecRow[]
  hasProductOptions: boolean
  productOptionTitle: string
  productOptions: ProductOption[]
  weight: string
  weightUnit: 'kg' | 'gm'
  isCustomisable: boolean
  customisationRequired: boolean
  customisationLabel: string
  useProductTaxSettings: boolean
  gstRate: string
  hsnSacCode: string
  priceIncludesTax: boolean
  handlingFeeEnabled: boolean
  handlingFeeAmount: string
  handlingFeeType: 'fixed' | 'per_qty'
  handlingFeeNote: string
  isNew: boolean
  isOnSale: boolean
  showStockOnStore: boolean
  disableProductReview: TriStateValue
  disablePublicReviewSubmissions: TriStateValue
  requireManualApprovalForPublicReviewSubmissions: TriStateValue
  whatsappEnquiryEnabled: TriStateValue
  disableCart: TriStateValue
  disablePrice: TriStateValue
  useProductWarranty: boolean
  warrantyPeriod: string
  warrantyUnit: WarrantyUnit
  warrantyNote: string
  useProductReturnPolicy: boolean
  returnWindowDays: string
}

/** Prefer `media`; fall back to legacy `images`/`imageOptions` for unmigrated docs. */
export const resolveProductMedia = (product: {
  media?: ProductMediaItem[]
  images?: string[]
  imageOptions?: Array<{ imageId: string; fitMode?: ImageFitMode }>
}): ProductMediaItem[] => {
  if (Array.isArray(product.media)) return product.media
  if (!Array.isArray(product.images) || product.images.length === 0) return []
  const fitById = new Map<string, ImageFitMode>()
  for (const option of product.imageOptions ?? []) {
    if (option.imageId) {
      fitById.set(option.imageId, option.fitMode === 'fit' ? 'fit' : 'cover')
    }
  }
  return product.images
    .filter((imageId): imageId is string => typeof imageId === 'string' && imageId.length > 0)
    .map((imageId) => ({
      kind: 'image' as const,
      imageId,
      fitMode: fitById.get(imageId) ?? 'cover',
    }))
}

export const createEmptyNewProductForm = (): NewProductFormState => ({
  media: [],
  productName: '',
  price: '',
  originalPrice: '',
  showOriginalPrice: false,
  brand: '',
  productCode: '',
  stock: '10',
  minPurchaseQtyEnabled: false,
  minPurchaseQty: '',
  isDigital: false,
  description: '',
  features: [],
  specifications: [],
  hasProductOptions: false,
  productOptionTitle: 'Size',
  productOptions: [],
  weight: '',
  weightUnit: 'kg',
  isCustomisable: false,
  customisationRequired: false,
  customisationLabel: '',
  useProductTaxSettings: false,
  gstRate: '',
  hsnSacCode: '',
  priceIncludesTax: true,
  handlingFeeEnabled: false,
  handlingFeeAmount: '',
  handlingFeeType: 'fixed',
  handlingFeeNote: '',
  isNew: false,
  isOnSale: false,
  showStockOnStore: false,
  disableProductReview: 'default',
  disablePublicReviewSubmissions: 'default',
  requireManualApprovalForPublicReviewSubmissions: 'default',
  whatsappEnquiryEnabled: 'default',
  disableCart: 'default',
  disablePrice: 'default',
  useProductWarranty: false,
  warrantyPeriod: '',
  warrantyUnit: 'days',
  warrantyNote: '',
  useProductReturnPolicy: false,
  returnWindowDays: '',
})

export const sanitizeDecimalInput = (value: string): string =>
  value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')

export const sanitizeIntegerInput = (value: string): string => value.replace(/[^0-9]/g, '')

export const slugifyOptionTitle = (title: string): string =>
  title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'option'

export const createProductOption = (title: string, stock = 0): ProductOption => {
  const trimmed = title.trim()
  return {
    id: createProductOptionId(),
    slug: slugifyOptionTitle(trimmed || 'option'),
    title: trimmed,
    stock,
    inStock: stock > 0,
  }
}

export const productOptionFromApi = (opt: {
  slug?: string
  title: string
  stock: number
  inStock?: boolean
}): ProductOption => {
  const trimmed = opt.title.trim()
  return {
    id: createProductOptionId(),
    slug: opt.slug?.trim() || slugifyOptionTitle(trimmed || 'option'),
    title: trimmed,
    stock: opt.stock,
    inStock: opt.inStock ?? opt.stock > 0,
  }
}

export const patchProductOption = (
  option: ProductOption,
  patch: Partial<Pick<ProductOption, 'title' | 'stock'>>,
): ProductOption => {
  const title = patch.title !== undefined ? patch.title : option.title
  const stock = patch.stock !== undefined ? patch.stock : option.stock
  const trimmedTitle = title.trim()
  const titleChanged =
    patch.title !== undefined && trimmedTitle !== option.title.trim()

  return {
    id: option.id,
    slug: titleChanged ? slugifyOptionTitle(trimmedTitle || 'option') : option.slug,
    title,
    stock,
    inStock: stock > 0,
  }
}

export const productOptionsToPayload = (options: ProductOption[]): ProductOptionPayload[] =>
  options
    .filter((opt) => opt.title.trim())
    .map((opt) => ({
      slug: opt.slug,
      title: opt.title.trim(),
      stock: opt.stock,
      inStock: opt.stock > 0,
    }))

export const createSpecRow = (key = '', value = ''): SpecRow => ({
  id: `spec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  key,
  value,
})

export type NewProductFieldErrors = Partial<{
  productName: string
  price: string
  minPurchaseQty: string
  productOptions: string
}>

export type NewProductValidationResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors: NewProductFieldErrors }

export const validateNewProductForm = (
  form: NewProductFormState,
): NewProductValidationResult => {
  const fieldErrors: NewProductFieldErrors = {}

  if (!form.productName.trim()) {
    fieldErrors.productName = 'Product name is required'
  }

  const price = Number.parseFloat(form.price)
  if (!form.price.trim() || Number.isNaN(price) || price <= 0) {
    fieldErrors.price = 'Enter a valid price greater than 0'
  }

  if (!form.isDigital && form.minPurchaseQtyEnabled) {
    const minQty = Number.parseInt(form.minPurchaseQty, 10)
    if (!form.minPurchaseQty.trim() || Number.isNaN(minQty) || minQty < 1) {
      fieldErrors.minPurchaseQty = 'Minimum purchase quantity must be at least 1'
    }
  }

  if (!form.isDigital && form.hasProductOptions) {
    const namedOptions = form.productOptions.filter((option) => option.title.trim())
    if (namedOptions.length === 0) {
      fieldErrors.productOptions = 'Add at least one option with a name'
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    const message =
      fieldErrors.productName ??
      fieldErrors.price ??
      fieldErrors.minPurchaseQty ??
      fieldErrors.productOptions!
    return { ok: false, message, fieldErrors }
  }

  if (!form.isDigital && form.useProductWarranty) {
    const days = warrantyDisplayToDays(form.warrantyPeriod, form.warrantyUnit)
    if (days === null) {
      return {
        ok: false,
        message:
          form.warrantyUnit === 'years'
            ? `Warranty period must be between 1 and ${MAX_WARRANTY_YEARS} years.`
            : `Warranty period must be between 1 and ${MAX_WARRANTY_DAYS} days.`,
        fieldErrors: {},
      }
    }
  }

  if (!form.isDigital && form.useProductReturnPolicy) {
    const days = Number.parseInt(form.returnWindowDays, 10)
    if (!Number.isInteger(days) || days < 1 || days > MAX_RETURN_DAYS) {
      return {
        ok: false,
        message: `Return window must be a number between 1 and ${MAX_RETURN_DAYS}.`,
        fieldErrors: {},
      }
    }
  }

  return { ok: true }
}

export const firstNewProductFieldErrorId = (
  fieldErrors: NewProductFieldErrors,
): string | null => {
  if (fieldErrors.productName) return 'product-name'
  if (fieldErrors.price) return 'product-price'
  if (fieldErrors.minPurchaseQty) return 'min-purchase-qty'
  if (fieldErrors.productOptions) return 'product-options-section'
  return null
}

import { deepEqual } from '@/lib/deep-equal'

export const isFormDirty = <T>(a: T, b: T): boolean => !deepEqual(a, b)

export const discountPercentOff = (
  price: string,
  originalPrice: string,
): number | null => {
  const p = Number.parseFloat(price)
  const o = Number.parseFloat(originalPrice)
  if (Number.isNaN(p) || Number.isNaN(o)) return null
  const pct = numericDiscountPercentOff(p, o)
  return pct > 0 ? pct : null
}

const parseStock = (stock: string): number => {
  const parsed = Number.parseInt(stock, 10)
  return Number.isNaN(parsed) ? 0 : parsed
}

const specificationsToRecord = (rows: SpecRow[]): Record<string, string> => {
  const record: Record<string, string> = {}
  for (const row of rows) {
    const key = row.key.trim()
    const value = row.value.trim()
    if (key && value) record[key] = value
  }
  return record
}

const weightToGrams = (weight: string, unit: 'kg' | 'gm'): number | null => {
  const parsed = Number.parseFloat(weight)
  if (!weight.trim() || Number.isNaN(parsed) || parsed <= 0) return null
  return unit === 'kg' ? Math.round(parsed * 1000) : Math.round(parsed)
}

export const newProductFormToCreatePayload = (
  form: NewProductFormState,
): CreateProductPayload => {
  const stockNum = parseStock(form.stock)
  const isDigital = form.isDigital
  const useProductWarranty = !isDigital && form.useProductWarranty
  const useProductReturnPolicy = !isDigital && form.useProductReturnPolicy

  const payload: CreateProductPayload = {
    name: form.productName.trim(),
    price: Number.parseFloat(form.price),
    originalPrice:
      form.showOriginalPrice && form.originalPrice && !Number.isNaN(Number.parseFloat(form.originalPrice))
        ? Number.parseFloat(form.originalPrice)
        : null,
    brand: form.brand.trim(),
    productCode: form.productCode.trim(),
    description: form.description.trim(),
    media: form.media,
    stockCount: 0,
    // Options on: any option with stock; options off: simple stock field (not stale form.stock when variants exist).
    inStock:
      !isDigital &&
      (form.hasProductOptions
        ? form.productOptions.some((opt) => opt.stock > 0)
        : stockNum > 0),
    isDigital,
    minPurchaseQtyEnabled: !isDigital && form.minPurchaseQtyEnabled,
    minPurchaseQty:
      isDigital || !form.minPurchaseQtyEnabled
        ? null
        : Number.parseInt(form.minPurchaseQty, 10) || null,
    features: form.features.map((f) => f.trim()).filter(Boolean),
    specifications: specificationsToRecord(form.specifications),
    hasProductOptions: false,
    productOptionTitle: form.productOptionTitle.trim() || 'Size',
    productOptions: [],
    isCustomisable: false,
    customisationRequired: false,
    customisationLabel: '',
    useProductTaxSettings: form.useProductTaxSettings,
    gstRate:
      form.useProductTaxSettings && form.gstRate.trim()
        ? Number.parseFloat(form.gstRate)
        : 0,
    hsnSacCode: form.useProductTaxSettings ? form.hsnSacCode.trim() : '',
    priceIncludesTax: form.useProductTaxSettings ? form.priceIncludesTax : true,
    handlingFee: form.handlingFeeEnabled
      ? {
          enabled: true,
          amount: Number.parseFloat(form.handlingFeeAmount),
          type: form.handlingFeeType,
          note: form.handlingFeeNote.trim(),
        }
      : { enabled: false, amount: 0, type: 'fixed', note: '' },
    isNew: form.isNew,
    isOnSale: form.isOnSale,
    showStockOnStore: !isDigital && form.showStockOnStore,
    weightAndDimensions: null,
    useProductWarranty,
    warrantyPeriodDays: useProductWarranty
      ? warrantyDisplayToDays(form.warrantyPeriod, form.warrantyUnit)!
      : 0,
    warrantyNote: useProductWarranty ? form.warrantyNote.trim() : '',
    useProductReturnPolicy,
    returnWindowDays: useProductReturnPolicy
      ? Number.parseInt(form.returnWindowDays, 10)
      : 0,
  }

  for (const field of PRODUCT_OVERRIDE_FIELDS) {
    if (form[field] === 'default') {
      delete payload[field]
    } else {
      payload[field] = form[field] === 'true'
    }
  }

  if (!isDigital) {
    if (form.hasProductOptions) {
      payload.hasProductOptions = true
      payload.productOptions = productOptionsToPayload(form.productOptions)
    } else {
      payload.productOptions = [
        {
          slug: slugifyOptionTitle('default'),
          title: 'default',
          stock: stockNum,
          inStock: stockNum > 0,
        },
      ]
    }

    if (form.isCustomisable) {
      payload.isCustomisable = true
      payload.customisationRequired = form.customisationRequired
      payload.customisationLabel =
        form.customisationLabel.trim() || DEFAULT_CUSTOMISATION_LABEL
    }

    const weightGrams = weightToGrams(form.weight, form.weightUnit)
    if (weightGrams != null) {
      payload.weightAndDimensions = {
        weight: weightGrams,
        unit: form.weightUnit,
      }
    }
  }

  return payload
}

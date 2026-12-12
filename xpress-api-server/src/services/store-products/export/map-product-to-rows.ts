import { siteAssetUrl } from '../../public-api/mappers'
import type { CanonicalRow } from '../import/header-aliases'
import { resolveProductMediaFromDoc } from '../product-media'

export type ExportProductDoc = {
  _id: { toString(): string }
  siteId?: unknown
  name?: unknown
  slug?: unknown
  description?: unknown
  brand?: unknown
  productCode?: unknown
  price?: unknown
  originalPrice?: unknown
  stockCount?: unknown
  hsnSacCode?: unknown
  gstRate?: unknown
  weightAndDimensions?: unknown
  hasProductOptions?: unknown
  productOptionTitle?: unknown
  productOptions?: unknown
  linkedCategories?: unknown
  images?: unknown
  imageOptions?: unknown
  media?: unknown
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return ''
}

function asNumberString(value: unknown): string {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    if (Number.isFinite(n)) return String(n)
  }
  return ''
}

function imageUrls(siteId: string, doc: ExportProductDoc): string[] {
  const media = resolveProductMediaFromDoc(doc as Record<string, unknown>)
  const urls: string[] = []
  const seen = new Set<string>()
  for (const item of media) {
    if (item.kind !== 'image') continue
    const url = siteAssetUrl(siteId, item.imageId)
    if (!url || seen.has(url)) continue
    seen.add(url)
    urls.push(url)
  }
  return urls
}

type ProductOption = { title: string; stock: number }

function realOptions(doc: ExportProductDoc): ProductOption[] {
  if (doc.hasProductOptions !== true) return []
  if (!Array.isArray(doc.productOptions)) return []
  const out: ProductOption[] = []
  for (const raw of doc.productOptions) {
    if (!raw || typeof raw !== 'object') continue
    const title = asString((raw as { title?: unknown }).title)
    if (!title || title.toLowerCase() === 'default') continue
    const stockRaw = (raw as { stock?: unknown }).stock
    const stock =
      typeof stockRaw === 'number' && Number.isFinite(stockRaw) && stockRaw >= 0
        ? Math.floor(stockRaw)
        : 0
    out.push({ title, stock })
  }
  return out
}

function optionAxisFields(
  productOptionTitle: string,
  optionValue: string,
): Pick<
  CanonicalRow,
  | 'optionName'
  | 'optionValue'
  | 'option1Name'
  | 'option1Value'
  | 'option2Name'
  | 'option2Value'
  | 'option3Name'
  | 'option3Value'
> {
  const names = productOptionTitle
    .split(' / ')
    .map((part) => part.trim())
    .filter(Boolean)
  const values = optionValue
    .split(' / ')
    .map((part) => part.trim())
    .filter(Boolean)

  if (names.length >= 2 && values.length >= 2) {
    const fields: CanonicalRow = {}
    const axes = Math.min(3, names.length, values.length)
    if (axes >= 1) {
      fields.option1Name = names[0]
      fields.option1Value = values[0]
    }
    if (axes >= 2) {
      fields.option2Name = names[1]
      fields.option2Value = values[1]
    }
    if (axes >= 3) {
      fields.option3Name = names[2]
      fields.option3Value = values[2]
    }
    return fields
  }

  return {
    optionName: productOptionTitle || 'Option',
    optionValue,
  }
}

function weightFields(doc: ExportProductDoc): Pick<
  CanonicalRow,
  'weight' | 'weightUnit' | 'variantGrams'
> {
  const wd = doc.weightAndDimensions
  if (!wd || typeof wd !== 'object') return {}
  const weight = (wd as { weight?: unknown }).weight
  const unit = (wd as { unit?: unknown }).unit
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) return {}
  const weightUnit = unit === 'gm' || unit === 'kg' ? unit : 'kg'
  const grams = weightUnit === 'kg' ? Math.round(weight * 1000) : Math.round(weight)
  return {
    weight: String(weight),
    weightUnit,
    variantGrams: grams > 0 ? String(grams) : undefined,
  }
}

function baseProductFields(
  doc: ExportProductDoc,
  categoryTitle: string,
): CanonicalRow {
  const compareAt = asNumberString(doc.originalPrice)
  const gst = asNumberString(doc.gstRate)
  return {
    handle: asString(doc.slug),
    title: asString(doc.name),
    description: asString(doc.description),
    brand: asString(doc.brand),
    price: asNumberString(doc.price),
    compareAtPrice: compareAt || undefined,
    hsn: asString(doc.hsnSacCode) || undefined,
    gstRate: gst || undefined,
    category: categoryTitle || undefined,
    productType: categoryTitle || undefined,
    ...weightFields(doc),
  }
}

/**
 * Map one product document to CSV rows matching import grouping rules:
 * one row per real option (or a single row), plus sparse image-only rows for extras.
 */
export function mapProductToExportRows(
  siteId: string,
  doc: ExportProductDoc,
  categoryTitle: string,
): CanonicalRow[] {
  const base = baseProductFields(doc, categoryTitle)
  const images = imageUrls(siteId, doc)
  const options = realOptions(doc)
  const optionTitle = asString(doc.productOptionTitle)
  const productCode = asString(doc.productCode)

  const rows: CanonicalRow[] = []

  if (options.length === 0) {
    const stock =
      typeof doc.stockCount === 'number' && Number.isFinite(doc.stockCount)
        ? Math.max(0, Math.floor(doc.stockCount))
        : 0
    rows.push({
      ...base,
      productCode: productCode || undefined,
      stock: String(stock),
      imageSrc: images[0],
      imagePosition: images[0] ? '1' : undefined,
    })
  } else {
    options.forEach((opt, index) => {
      rows.push({
        ...base,
        productCode: index === 0 && productCode ? productCode : undefined,
        stock: String(opt.stock),
        ...optionAxisFields(optionTitle, opt.title),
        imageSrc: index === 0 ? images[0] : undefined,
        imagePosition: index === 0 && images[0] ? '1' : undefined,
      })
    })
  }

  for (let i = 1; i < images.length; i += 1) {
    rows.push({
      handle: base.handle,
      title: base.title,
      imageSrc: images[i],
      imagePosition: String(i + 1),
    })
  }

  return rows
}

/** First linked category id on the product, if any. */
export function firstLinkedCategoryId(doc: ExportProductDoc): string | null {
  if (!Array.isArray(doc.linkedCategories) || doc.linkedCategories.length === 0) {
    return null
  }
  const first = doc.linkedCategories[0]
  if (!first || typeof first !== 'object') return null
  const id = (first as { categoryId?: unknown }).categoryId
  return typeof id === 'string' && id ? id : null
}

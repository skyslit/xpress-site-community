import type { CanonicalRow } from './header-aliases'
import { MAX_VARIANTS_PER_HANDLE } from './constants'

export type ImportIssue = {
  level: 'error' | 'warning'
  rowNumbers: number[]
  handle?: string
  message: string
}

export type NormalizedOption = {
  slug: string
  title: string
  stock: number
  inStock: boolean
  sourceRowNumber: number
}

export type NormalizedProductGroup = {
  groupKey: string
  handle: string
  name: string
  description: string
  brand: string
  productCode: string
  price: number
  originalPrice: number | null
  hsnSacCode: string
  gstRate: number | undefined
  weightAndDimensions: { weight: number; unit: 'kg' | 'gm' } | null
  category: string
  productOptionTitle: string
  productOptions: NormalizedOption[]
  hasProductOptions: boolean
  stockCount: number
  inStock: boolean
  sourceRowNumbers: number[]
  imageRefs: string[]
}

/** Same slug rule used when creating imported products. */
export function kebabImportSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function slugifyOptionTitle(title: string): string {
  return kebabImportSlug(title) || 'option'
}

function parseNumber(value: string | undefined): number | null {
  if (value === undefined || value.trim() === '') return null
  const cleaned = value.replace(/,/g, '').trim()
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

function parseStock(value: string | undefined): number {
  const n = parseNumber(value)
  if (n === null) return 0
  return Math.max(0, Math.floor(n))
}

function collectOptionAxis(row: CanonicalRow): { names: string[]; values: string[] } {
  const names: string[] = []
  const values: string[] = []

  const push = (name?: string, value?: string) => {
    const n = name?.trim() ?? ''
    const v = value?.trim() ?? ''
    if (!n && !v) return
    names.push(n || 'Option')
    values.push(v)
  }

  // Prefer Option1/2/3 when present; otherwise simple Option Name/Value
  const hasNumbered =
    Boolean(row.option1Name || row.option1Value) ||
    Boolean(row.option2Name || row.option2Value) ||
    Boolean(row.option3Name || row.option3Value)

  if (hasNumbered) {
    push(row.option1Name, row.option1Value)
    push(row.option2Name, row.option2Value)
    push(row.option3Name, row.option3Value)
  } else {
    push(row.optionName, row.optionValue)
  }

  return { names, values }
}

function flattenOption(row: CanonicalRow): {
  optionTitle: string
  optionValue: string
  hasOptions: boolean
} {
  const { names, values } = collectOptionAxis(row)
  const meaningful = values.some((v) => v.trim() !== '')
  if (!meaningful) {
    return { optionTitle: '', optionValue: '', hasOptions: false }
  }
  // Shopify single-variant placeholder is not a real option
  if (
    names.length === 1 &&
    names[0]!.trim().toLowerCase() === 'title' &&
    values[0]!.trim().toLowerCase() === 'default title'
  ) {
    return { optionTitle: '', optionValue: '', hasOptions: false }
  }
  const optionTitle = names.filter(Boolean).join(' / ') || 'Option'
  const optionValue = values.filter((v) => v.trim() !== '').join(' / ')
  return { optionTitle, optionValue, hasOptions: true }
}

function parseWeight(
  weightRaw: string | undefined,
  unitRaw: string | undefined,
  gramsRaw?: string,
): { weight: number; unit: 'kg' | 'gm' } | null {
  // Shopify Variant Grams is always grams, regardless of Variant Weight Unit.
  if (gramsRaw !== undefined && gramsRaw.trim() !== '') {
    const grams = parseNumber(gramsRaw)
    if (grams === null || grams <= 0) return null
    return { weight: grams, unit: 'gm' }
  }

  const weight = parseNumber(weightRaw)
  if (weight === null || weight <= 0) return null
  const unitLower = (unitRaw ?? 'kg').trim().toLowerCase()
  if (unitLower === 'g' || unitLower === 'gm' || unitLower === 'gram' || unitLower === 'grams') {
    return { weight, unit: 'gm' }
  }
  if (unitLower === 'kg' || unitLower === 'kgs' || unitLower === 'kilogram' || unitLower === 'kilograms') {
    return { weight, unit: 'kg' }
  }
  if (unitLower === 'lb' || unitLower === 'lbs' || unitLower === 'pound' || unitLower === 'pounds') {
    return { weight: Math.round(weight * 0.453592 * 1000) / 1000, unit: 'kg' }
  }
  if (unitLower === 'oz' || unitLower === 'ounce' || unitLower === 'ounces') {
    return { weight: Math.round(weight * 28.3495), unit: 'gm' }
  }
  return { weight, unit: 'kg' }
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

const FILE_ID_RE = /^[a-f0-9]{24}$/i

export function isImportFileId(value: string): boolean {
  return FILE_ID_RE.test(value)
}

function isKeptImageRef(value: string): boolean {
  return isHttpsUrl(value) || isImportFileId(value)
}

function collectImageRefs(
  rows: Array<{ rowNumber: number; data: CanonicalRow }>,
  handle: string | undefined,
  warnings: ImportIssue[],
): string[] {
  const candidates: Array<{
    ref: string
    position: number | null
    order: number
  }> = []

  for (let i = 0; i < rows.length; i += 1) {
    const { rowNumber, data } = rows[i]!
    const raw = data.imageSrc?.trim()
    if (!raw) continue
    if (!isKeptImageRef(raw)) {
      warnings.push({
        level: 'warning',
        rowNumbers: [rowNumber],
        handle,
        message: 'Image is not an https URL or an uploaded photo and was skipped.',
      })
      continue
    }
    const pos = parseNumber(data.imagePosition)
    candidates.push({
      ref: raw,
      position: pos !== null && pos > 0 ? pos : null,
      order: i,
    })
  }

  candidates.sort((a, b) => {
    if (a.position !== null && b.position !== null && a.position !== b.position) {
      return a.position - b.position
    }
    if (a.position !== null && b.position === null) return -1
    if (a.position === null && b.position !== null) return 1
    return a.order - b.order
  })

  const refs: string[] = []
  const seen = new Set<string>()
  for (const candidate of candidates) {
    if (seen.has(candidate.ref)) continue
    seen.add(candidate.ref)
    refs.push(candidate.ref)
  }
  return refs
}

/** Extra Shopify image rows (Handle + Image Src, even if Title is repeated) are not variants. */
function isSparseExtraRow(data: CanonicalRow): boolean {
  return (
    !data.price?.trim() &&
    !data.productCode?.trim() &&
    !data.stock?.trim() &&
    !flattenOption(data).hasOptions
  )
}

function groupKeyForRow(row: CanonicalRow, rowNumber: number): string {
  const handle = row.handle?.trim()
  if (handle) return `handle:${handle.toLowerCase()}`
  const title = row.title?.trim()
  if (title) return `title:${title.toLowerCase()}`
  return `row:${rowNumber}`
}

export function normalizeProductGroups(
  rows: Array<{ rowNumber: number; data: CanonicalRow }>,
): { groups: NormalizedProductGroup[]; issues: ImportIssue[] } {
  const issues: ImportIssue[] = []
  const buckets = new Map<
    string,
    {
      rows: Array<{ rowNumber: number; data: CanonicalRow }>
    }
  >()

  for (const entry of rows) {
    const key = groupKeyForRow(entry.data, entry.rowNumber)
    const bucket = buckets.get(key)
    if (bucket) bucket.rows.push(entry)
    else buckets.set(key, { rows: [entry] })
  }

  const groups: NormalizedProductGroup[] = []

  for (const [groupKey, bucket] of buckets) {
    const warnings: ImportIssue[] = []
    const sourceRowNumbers = bucket.rows.map((r) => r.rowNumber)

    if (bucket.rows.length > MAX_VARIANTS_PER_HANDLE) {
      issues.push({
        level: 'error',
        rowNumbers: sourceRowNumbers,
        handle: bucket.rows[0]?.data.handle,
        message: `Too many variant rows for one product (max ${MAX_VARIANTS_PER_HANDLE}).`,
      })
      continue
    }

    const first =
      bucket.rows.find((r) => r.data.title?.trim() && !isSparseExtraRow(r.data))
        ?.data ??
      bucket.rows.find((r) => r.data.title?.trim())?.data ??
      bucket.rows[0]!.data
    const name = (first.title ?? '').trim()
    if (!name) {
      issues.push({
        level: 'error',
        rowNumbers: sourceRowNumbers,
        handle: first.handle,
        message: 'Title is required.',
      })
      continue
    }

    // Price: use first defined price in group; all rows should agree
    let price: number | null = null
    for (const { rowNumber, data } of bucket.rows) {
      if (isSparseExtraRow(data)) continue
      const p = parseNumber(data.price)
      if (data.price !== undefined && data.price.trim() !== '' && p === null) {
        issues.push({
          level: 'error',
          rowNumbers: [rowNumber],
          handle: data.handle,
          message: `Invalid Price "${data.price}".`,
        })
      } else if (p !== null) {
        if (price === null) price = p
        else if (price !== p) {
          warnings.push({
            level: 'warning',
            rowNumbers: [rowNumber],
            handle: data.handle,
            message: `Price differs within product group; using ${price}.`,
          })
        }
      }
    }

    if (price === null) {
      issues.push({
        level: 'error',
        rowNumbers: sourceRowNumbers,
        handle: first.handle,
        message:
          'Price is required to create products. Add a Price column or download the sample CSV template.',
      })
      continue
    }

    if (price < 0) {
      issues.push({
        level: 'error',
        rowNumbers: sourceRowNumbers,
        handle: first.handle,
        message: 'Price must be a non-negative number.',
      })
      continue
    }

    const compareAt = parseNumber(first.compareAtPrice)
    const originalPrice =
      compareAt !== null && compareAt >= 0 ? compareAt : null

    const skus = bucket.rows
      .map((r) => r.data.productCode?.trim())
      .filter((s): s is string => Boolean(s))
    const uniqueSkus = [...new Set(skus)]
    const productCode = uniqueSkus[0] ?? ''
    if (uniqueSkus.length > 1) {
      warnings.push({
        level: 'warning',
        rowNumbers: sourceRowNumbers,
        handle: first.handle,
        message: `Multiple SKUs in this product group (${uniqueSkus.join(', ')}); only "${productCode}" is stored as Product Code. Option-level SKUs are not supported.`,
      })
    }

    const options: NormalizedOption[] = []
    let productOptionTitle = ''
    let anyHasOptions = false

    for (const { rowNumber, data } of bucket.rows) {
      if (isSparseExtraRow(data)) continue
      const flat = flattenOption(data)
      if (!flat.hasOptions) continue
      anyHasOptions = true
      if (!productOptionTitle) productOptionTitle = flat.optionTitle
      else if (productOptionTitle !== flat.optionTitle) {
        warnings.push({
          level: 'warning',
          rowNumbers: [rowNumber],
          handle: data.handle,
          message: `Option axis names differ within group; using "${productOptionTitle}".`,
        })
      }
      const stock = parseStock(data.stock)
      const title = flat.optionValue || 'Default'
      options.push({
        slug: slugifyOptionTitle(title),
        title,
        stock,
        inStock: stock > 0,
        sourceRowNumber: rowNumber,
      })
    }

    // Deduplicate option titles (keep first, sum stock of dupes)
    const deduped: NormalizedOption[] = []
    const seen = new Map<string, number>()
    for (const opt of options) {
      const key = opt.title.toLowerCase()
      const idx = seen.get(key)
      if (idx === undefined) {
        seen.set(key, deduped.length)
        deduped.push(opt)
      } else {
        const existing = deduped[idx]!
        existing.stock += opt.stock
        existing.inStock = existing.stock > 0
        warnings.push({
          level: 'warning',
          rowNumbers: [opt.sourceRowNumber],
          handle: first.handle,
          message: `Duplicate option "${opt.title}"; stock values were combined.`,
        })
      }
    }

    const handle = (first.handle ?? '').trim()

    let stockCount = 0
    let inStock = true
    if (anyHasOptions && deduped.length > 0) {
      stockCount = deduped.reduce((sum, o) => sum + o.stock, 0)
      inStock = deduped.some((o) => o.inStock)
    } else {
      // Single product: sum stock from real variant rows, ignore image-only extras
      stockCount = bucket.rows.reduce(
        (sum, r) => (isSparseExtraRow(r.data) ? sum : sum + parseStock(r.data.stock)),
        0,
      )
      inStock = stockCount > 0
    }

    const gstParsed = parseNumber(first.gstRate)
    const weightAndDimensions = parseWeight(
      first.weight,
      first.weightUnit,
      first.variantGrams,
    )
    const imageRefs = collectImageRefs(bucket.rows, first.handle, warnings)

    groups.push({
      groupKey,
      handle,
      name,
      description: (first.description ?? '').trim(),
      brand: (first.brand ?? '').trim(),
      productCode,
      price,
      originalPrice,
      hsnSacCode: (first.hsn ?? '').trim(),
      gstRate: gstParsed !== null && gstParsed >= 0 ? gstParsed : undefined,
      weightAndDimensions,
      category: (first.category ?? first.productType ?? '').trim(),
      productOptionTitle: anyHasOptions ? productOptionTitle : '',
      productOptions: anyHasOptions ? deduped : [],
      hasProductOptions: anyHasOptions && deduped.length > 0,
      stockCount,
      inStock,
      sourceRowNumbers,
      imageRefs,
    })

    issues.push(...warnings)
  }

  return { groups, issues }
}

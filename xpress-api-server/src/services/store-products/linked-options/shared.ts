import { ObjectId, type Db } from 'mongodb'

export const LINKED_OPTIONS_COLLECTION = 'productVarients'

export type LinkedOptionItem = { name: string }

export type LinkedOption = {
  optionId?: string
  label?: string
  showImageAndPrice?: boolean
  items: LinkedOptionItem[]
}

export type LinkedMapping = {
  match?: Record<string, string>
  productId?: string | null
  slug?: string
  productTitle?: string
  productImageId?: string
}

export function productVarientsFilter(siteId: string, productId: string) {
  return {
    siteId,
    $or: [
      { 'mappings.productId': productId },
      { productId },
    ],
  }
}

export async function findStoreProduct(
  db: Db,
  siteId: string,
  productId: string,
): Promise<Record<string, unknown> | null> {
  if (!ObjectId.isValid(productId)) return null
  const filter = { _id: new ObjectId(productId), siteId }
  const published = await db.collection('products').findOne(filter)
  if (published) return published as Record<string, unknown>
  const unpublished = await db.collection('unpublishedProducts').findOne(filter)
  return unpublished ? (unpublished as Record<string, unknown>) : null
}

export function matchKey(match: Record<string, string>): string {
  return JSON.stringify(
    Object.keys(match)
      .sort()
      .reduce((acc: Record<string, string>, key) => {
        acc[key] = match[key]
        return acc
      }, {}),
  )
}

function cartesian<T>(arrays: T[][]): T[][] {
  if (arrays.length === 0) return [[]]
  const [first, ...rest] = arrays
  const restProduct = cartesian(rest)
  return (first || []).flatMap((item) => restProduct.map((r) => [item, ...r]))
}

export function regenerateMappings(
  options: LinkedOption[],
  existingMappings: LinkedMapping[] = [],
): LinkedMapping[] {
  const existingByKey: Record<
    string,
    { productId: string | null; slug: string; productTitle: string; productImageId: string }
  > = {}

  for (const mapping of existingMappings) {
    const match = mapping?.match && typeof mapping.match === 'object' ? mapping.match : {}
    const key = matchKey(match)
    existingByKey[key] = {
      productId: mapping?.productId ?? null,
      slug: typeof mapping.slug === 'string' ? mapping.slug : '',
      productTitle: typeof mapping.productTitle === 'string' ? mapping.productTitle : '',
      productImageId: typeof mapping.productImageId === 'string' ? mapping.productImageId : '',
    }
  }

  const opts = options.filter(
    (option) =>
      (option?.optionId || option?.label) &&
      Array.isArray(option.items) &&
      option.items.length > 0,
  )
  if (opts.length === 0) return []

  const optionKeys = opts.map(
    (option) => option.optionId ?? ((option.label || '').trim() || 'Option'),
  )
  const itemNamesPerOption = opts.map((option) => (option.items || []).map((item) => item.name))
  const combinations = cartesian(itemNamesPerOption)

  return combinations.map((combo) => {
    const match: Record<string, string> = {}
    optionKeys.forEach((key, index) => {
      match[key] = combo[index] ?? ''
    })
    const key = matchKey(match)
    const existing = existingByKey[key]
    return {
      match,
      productId: existing?.productId ?? null,
      slug: existing?.slug ?? '',
      productTitle: existing?.productTitle ?? '',
      productImageId: existing?.productImageId ?? '',
    }
  })
}

export function getVariantAxisLabel(option: LinkedOption): string {
  return (option.label ?? '').trim() || 'Variant'
}

export function normalizeVariantAxisLabel(label: string): string {
  return label.trim().toLowerCase()
}

export function isDuplicateVariantAxisLabel(
  label: string,
  options: LinkedOption[],
  excludeOptionId?: string,
): boolean {
  const normalized = normalizeVariantAxisLabel(label)
  if (!normalized) return false
  return options.some((option) => {
    if (excludeOptionId && option.optionId === excludeOptionId) return false
    return normalizeVariantAxisLabel(getVariantAxisLabel(option)) === normalized
  })
}

export function findOptionIndex(options: LinkedOption[], optionId: string): number {
  const optionIdStr = optionId.trim()
  if (!optionIdStr) return -1
  return options.findIndex((option) => option.optionId === optionIdStr)
}

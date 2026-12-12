/** Canonical field keys used after alias resolution. */
export type CanonicalField =
  | 'handle'
  | 'title'
  | 'description'
  | 'brand'
  | 'productCode'
  | 'price'
  | 'compareAtPrice'
  | 'stock'
  | 'optionName'
  | 'optionValue'
  | 'option1Name'
  | 'option1Value'
  | 'option2Name'
  | 'option2Value'
  | 'option3Name'
  | 'option3Value'
  | 'hsn'
  | 'weight'
  | 'variantGrams'
  | 'weightUnit'
  | 'gstRate'
  | 'category'
  | 'productType'
  | 'imageSrc'
  | 'imagePosition'

const ALIAS_TO_CANONICAL: Record<string, CanonicalField> = {
  handle: 'handle',
  title: 'title',
  name: 'title',
  description: 'description',
  'body (html)': 'description',
  body: 'description',
  brand: 'brand',
  vendor: 'brand',
  'product code': 'productCode',
  productcode: 'productCode',
  sku: 'productCode',
  'variant sku': 'productCode',
  price: 'price',
  'variant price': 'price',
  'compare at price': 'compareAtPrice',
  'compare-at price': 'compareAtPrice',
  'variant compare at price': 'compareAtPrice',
  stock: 'stock',
  'stock count': 'stock',
  'on hand (new)': 'stock',
  'on hand (current)': 'stock',
  'variant inventory qty': 'stock',
  'option name': 'optionName',
  'option value': 'optionValue',
  'option1 name': 'option1Name',
  'option1 value': 'option1Value',
  'option2 name': 'option2Name',
  'option2 value': 'option2Value',
  'option3 name': 'option3Name',
  'option3 value': 'option3Value',
  hsn: 'hsn',
  'hsn code': 'hsn',
  'hs code': 'hsn',
  'hsn/sac': 'hsn',
  weight: 'weight',
  'variant grams': 'variantGrams',
  'weight unit': 'weightUnit',
  'variant weight unit': 'weightUnit',
  'gst rate': 'gstRate',
  gst: 'gstRate',
  category: 'category',
  'product category': 'category',
  type: 'productType',
  'image src': 'imageSrc',
  'image position': 'imagePosition',
}

function normalizeHeaderKey(header: string): string {
  return header.trim().toLowerCase().replace(/\s+/g, ' ')
}

function resolveCanonicalField(header: string): CanonicalField | null {
  const key = normalizeHeaderKey(header)
  return ALIAS_TO_CANONICAL[key] ?? null
}

export type CanonicalRow = Partial<Record<CanonicalField, string>>

export function mapRowToCanonical(raw: Record<string, string>): CanonicalRow {
  const out: CanonicalRow = {}
  for (const [header, value] of Object.entries(raw)) {
    const field = resolveCanonicalField(header)
    if (!field) continue
    const trimmed = value.trim()
    if (!trimmed) continue
    // First non-empty wins if duplicate aliases map to same field
    if (out[field] === undefined) {
      out[field] = trimmed
    }
  }
  return out
}

export const IMPORT_GRID_COLUMNS: { key: CanonicalField; label: string }[] = [
  { key: 'handle', label: 'Handle' },
  { key: 'title', label: 'Title' },
  { key: 'description', label: 'Description' },
  { key: 'brand', label: 'Brand' },
  { key: 'productCode', label: 'Product Code' },
  { key: 'price', label: 'Price' },
  { key: 'compareAtPrice', label: 'Compare At Price' },
  { key: 'stock', label: 'Stock' },
  { key: 'optionName', label: 'Option Name' },
  { key: 'optionValue', label: 'Option Value' },
  { key: 'option1Name', label: 'Option1 Name' },
  { key: 'option1Value', label: 'Option1 Value' },
  { key: 'option2Name', label: 'Option2 Name' },
  { key: 'option2Value', label: 'Option2 Value' },
  { key: 'option3Name', label: 'Option3 Name' },
  { key: 'option3Value', label: 'Option3 Value' },
  { key: 'hsn', label: 'HSN' },
  { key: 'weight', label: 'Weight' },
  { key: 'variantGrams', label: 'Variant Grams' },
  { key: 'weightUnit', label: 'Weight Unit' },
  { key: 'gstRate', label: 'GST Rate' },
  { key: 'category', label: 'Category' },
  { key: 'productType', label: 'Type' },
  { key: 'imageSrc', label: 'Image Src' },
  { key: 'imagePosition', label: 'Image Position' },
]

export function canonicalToGridCells(data: CanonicalRow): Record<string, string> {
  const cells: Record<string, string> = {}
  for (const col of IMPORT_GRID_COLUMNS) {
    cells[col.key] = data[col.key] ?? ''
  }
  return cells
}

export function gridCellsToCanonical(cells: Record<string, string>): CanonicalRow {
  const out: CanonicalRow = {}
  for (const col of IMPORT_GRID_COLUMNS) {
    const value = cells[col.key]?.trim()
    if (value) out[col.key] = value
  }
  return out
}

export function csvHasTitleHeader(headers: string[]): boolean {
  return headers.some((header) => resolveCanonicalField(header) === 'title')
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import { MAX_IMPORT_PRODUCTS, MAX_IMPORT_ROWS } from './constants'
import {
  canonicalToGridCells,
  csvHasTitleHeader,
  IMPORT_GRID_COLUMNS,
  mapRowToCanonical,
  type CanonicalRow,
} from './header-aliases'
import {
  kebabImportSlug,
  normalizeProductGroups,
  type ImportIssue,
  type NormalizedProductGroup,
} from './normalize-rows'
import { parseCsv, rowsToObjects } from './parse-csv'

export type ImportGridColumn = { key: string; label: string }

export type ImportPreview = {
  rowCount: number
  productCount: number
  columns: ImportGridColumn[]
  rows: Array<{ cells: Record<string, string> }>
  errors: ImportIssue[]
  warnings: ImportIssue[]
  canImport: boolean
}

export async function previewFromCanonicalRows(
  siteId: string,
  canonicalRows: Array<{ rowNumber: number; data: CanonicalRow }>,
): Promise<{
  preview: ImportPreview
  groups: NormalizedProductGroup[]
}> {
  if (!ObjectId.isValid(siteId)) {
    throw serviceError('Invalid siteId format', 400)
  }

  if (canonicalRows.length > MAX_IMPORT_ROWS) {
    throw serviceError(
      `Too many data rows (max ${MAX_IMPORT_ROWS}). Split the file and import in batches.`,
      400,
    )
  }

  const { groups, issues } = normalizeProductGroups(canonicalRows)

  const codeOwners = new Map<string, string>()
  for (const group of groups) {
    const code = group.productCode.trim().toLowerCase()
    if (!code) continue
    const prior = codeOwners.get(code)
    if (prior && prior !== group.groupKey) {
      issues.push({
        level: 'error',
        rowNumbers: group.sourceRowNumbers,
        handle: group.handle,
        message: `Product Code "${group.productCode}" is used by more than one product in this file.`,
      })
    } else {
      codeOwners.set(code, group.groupKey)
    }
  }

  const db = getDb()
  const products = db.collection('products')
  const codes = groups.map((g) => g.productCode.trim()).filter(Boolean)
  const slugs = groups
    .map((g) => kebabImportSlug(g.handle || g.name))
    .filter((s) => Boolean(s) && /^[a-z0-9-]+$/.test(s))

  const codesLower = [...new Set(codes.map((c) => c.toLowerCase()))]

  const [existingCodes, existingSlugs] = await Promise.all([
    codesLower.length
      ? products
          .find(
            {
              siteId,
              productCode: { $type: 'string', $ne: '' },
              $expr: {
                $in: [
                  { $toLower: { $ifNull: ['$productCode', ''] } },
                  codesLower,
                ],
              },
            },
            { projection: { productCode: 1 } },
          )
          .toArray()
      : Promise.resolve([]),
    slugs.length
      ? products
          .find({ siteId, slug: { $in: slugs } }, { projection: { slug: 1 } })
          .toArray()
      : Promise.resolve([]),
  ])

  const existingCodeSet = new Set(
    existingCodes.map((d) => String(d.productCode ?? '').trim().toLowerCase()).filter(Boolean),
  )
  const existingSlugSet = new Set(
    existingSlugs.map((d) => String(d.slug ?? '').trim().toLowerCase()).filter(Boolean),
  )

  for (const group of groups) {
    const codeKey = group.productCode.trim().toLowerCase()
    if (codeKey && existingCodeSet.has(codeKey)) {
      issues.push({
        level: 'error',
        rowNumbers: group.sourceRowNumbers,
        handle: group.handle,
        message: `Product Code "${group.productCode}" already exists in this store. Create-only import cannot update existing products.`,
      })
    }
    const slugKey = kebabImportSlug(group.handle || group.name)
    if (group.handle && slugKey && existingSlugSet.has(slugKey)) {
      issues.push({
        level: 'error',
        rowNumbers: group.sourceRowNumbers,
        handle: group.handle,
        message: `Handle/slug "${slugKey}" already exists in this store. Create-only import cannot update existing products.`,
      })
    }
  }

  const errorRowSet = new Set(
    issues.filter((i) => i.level === 'error').flatMap((i) => i.rowNumbers),
  )
  let importableGroups = groups.filter(
    (g) => !g.sourceRowNumbers.some((n) => errorRowSet.has(n)),
  )

  const errors = issues.filter((i) => i.level === 'error')
  const warnings = issues.filter((i) => i.level === 'warning')

  const hasTitle = canonicalRows.some((r) => Boolean(r.data.title?.trim()))
  const hasPrice = canonicalRows.some((r) => Boolean(r.data.price?.trim()))

  if (!hasTitle) {
    importableGroups = []
  } else if (!hasPrice && groups.length === 0 && errors.length === 0) {
    errors.push({
      level: 'error',
      rowNumbers: [],
      message:
        'Price column is missing. Add a Price column or download the sample CSV template.',
    })
  }

  if (importableGroups.length > MAX_IMPORT_PRODUCTS) {
    errors.push({
      level: 'error',
      rowNumbers: [],
      message: `Too many products (max ${MAX_IMPORT_PRODUCTS}). Split the file and import in batches.`,
    })
    importableGroups = []
  }

  const preview: ImportPreview = {
    rowCount: canonicalRows.length,
    productCount: importableGroups.length,
    columns: IMPORT_GRID_COLUMNS.map((col) => ({ key: col.key, label: col.label })),
    rows: canonicalRows.map((r) => ({ cells: canonicalToGridCells(r.data) })),
    errors,
    warnings,
    canImport: importableGroups.length > 0,
  }

  return { preview, groups: importableGroups }
}

export async function buildImportPreview(
  siteId: string,
  csvText: string,
): Promise<{
  preview: ImportPreview
  groups: NormalizedProductGroup[]
}> {
  const { headers, rows } = parseCsv(csvText)
  if (headers.length === 0) {
    throw serviceError('CSV has no header row', 400)
  }

  if (!csvHasTitleHeader(headers)) {
    throw serviceError(
      'CSV must include a Title (or Name) column',
      400,
    )
  }

  if (rows.length > MAX_IMPORT_ROWS) {
    throw serviceError(
      `Too many data rows (max ${MAX_IMPORT_ROWS}). Split the file and import in batches.`,
      400,
    )
  }

  const objects = rowsToObjects(headers, rows)
  const canonicalRows = objects.map((obj, idx) => ({
    rowNumber: idx + 2,
    data: mapRowToCanonical(obj),
  }))

  return previewFromCanonicalRows(siteId, canonicalRows)
}

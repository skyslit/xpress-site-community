import { serviceError } from '../schemas'
import { getInFlightExportJob } from '../export/jobs'
import { MAX_IMPORT_ROWS } from './constants'
import { executeImport } from './execute-import'
import { gridCellsToCanonical } from './header-aliases'
import {
  createImportJobExclusive,
  finalizeImportJob,
  getActiveImportJob,
  getImportJob,
  serializeImportJob,
} from './jobs'

const EXPORT_BLOCKS_IMPORT =
  'A product export is in progress for this store. Wait for it to finish before importing.'
import { assertImportFileLimits, importFileBufferToCsvText } from './read-import-file'
import { buildImportPreview, previewFromCanonicalRows } from './validate-import'

export async function validateProductImport(siteId: string, file: {
  buffer: Buffer
  originalname?: string
}) {
  assertImportFileLimits(file.buffer, file.originalname)
  const text = importFileBufferToCsvText(file.buffer, file.originalname)
  const { preview } = await buildImportPreview(siteId, text)
  return preview
}

function asCellMap(row: unknown): Record<string, string> {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return {}
  const cells: Record<string, string> = {}
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === 'string') cells[key] = value
  }
  return cells
}

function canonicalRowsFromGrid(rows: unknown[]) {
  return rows
    .map((raw, idx) => ({
      rowNumber: idx + 2,
      data: gridCellsToCanonical(asCellMap(raw)),
    }))
    .filter((row) => Object.keys(row.data).length > 0)
}

function assertGridRowList(rows: unknown): unknown[] {
  if (!Array.isArray(rows)) {
    throw serviceError('rows is required', 400)
  }
  if (rows.length > MAX_IMPORT_ROWS) {
    throw serviceError(
      `Too many data rows (max ${MAX_IMPORT_ROWS}). Split the file and import in batches.`,
      400,
    )
  }
  return rows
}

/** Re-check an edited spreadsheet. Does not start a job. */
export async function validateProductImportRows(siteId: string, rows: unknown) {
  const list = assertGridRowList(rows)
  const { preview } = await previewFromCanonicalRows(siteId, canonicalRowsFromGrid(list))
  return preview
}

export async function startProductImport(siteId: string, rows: unknown) {
  const list = assertGridRowList(rows)
  const canonicalRows = canonicalRowsFromGrid(list)

  const { preview, groups } = await previewFromCanonicalRows(siteId, canonicalRows)

  if (groups.length === 0) {
    throw serviceError(
      preview.errors[0]?.message ??
        'No valid products to import. Fix the grid and try again.',
      400,
    )
  }

  // Avoid overlapping import + export load on the same API process / site.
  const activeExport = await getInFlightExportJob(siteId)
  if (activeExport) {
    throw serviceError(EXPORT_BLOCKS_IMPORT, 409)
  }

  const job = await createImportJobExclusive({
    siteId,
    productsPlanned: groups.length,
    groups,
  })

  void executeImport(siteId, job._id).catch(async (error) => {
    console.error('product import: execute failed', siteId, String(job._id), error)
    await finalizeImportJob(job._id, {
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Import failed unexpectedly',
    })
  })

  return { job: serializeImportJob(job) }
}

export async function getProductImportJob(siteId: string, jobId: string) {
  const job = await getImportJob(siteId, jobId)
  return serializeImportJob(job)
}

export async function getActiveProductImportJob(siteId: string) {
  const job = await getActiveImportJob(siteId)
  return job ? serializeImportJob(job) : null
}

import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import {
  serviceError,
  type StartProductExportBody,
} from '../schemas'
import {
  EXPORT_DOWNLOAD_FILENAME,
  exportCollectionName,
  MAX_EXPORT_PRODUCTS,
} from './constants'
import { executeExport } from './execute-export'
import { getActiveImportJob } from '../import/jobs'
import {
  createExportJobExclusive,
  csvBufferFromJob,
  finalizeExportJob,
  getActiveExportJob,
  getExportJob,
  serializeExportJob,
} from './jobs'

const IMPORT_BLOCKS_EXPORT =
  'A product import is in progress for this store. Wait for it to finish before exporting.'

function uniqueProductIds(productIds: string[]): string[] {
  const ids: string[] = []
  const seen = new Set<string>()
  for (const id of productIds) {
    if (seen.has(id)) continue
    seen.add(id)
    ids.push(id)
  }
  return ids
}

export async function startProductExport(
  siteId: string,
  input: StartProductExportBody,
) {
  const { source, mode } = input

  // Avoid overlapping import + export load on the same API process / site.
  const activeImport = await getActiveImportJob(siteId)
  if (activeImport) {
    throw serviceError(IMPORT_BLOCKS_EXPORT, 409)
  }

  const collection = getDb().collection(exportCollectionName(source))
  let productsPlanned = 0
  let productIds: string[] | undefined

  if (mode === 'selected') {
    // Body already validated by parseStartProductExportBody (hex ids, max length, non-empty).
    productIds = uniqueProductIds(input.productIds ?? [])
    const objectIds = productIds.map((id) => new ObjectId(id))
    productsPlanned = await collection.countDocuments({
      siteId,
      _id: { $in: objectIds },
    })
    if (productsPlanned === 0) {
      throw serviceError('None of the selected products were found to export', 400)
    }
  } else {
    productsPlanned = await collection.countDocuments({ siteId })
    if (productsPlanned === 0) {
      throw serviceError('No products found to export', 400)
    }
    if (productsPlanned > MAX_EXPORT_PRODUCTS) {
      throw serviceError(
        `Too many products to export (max ${MAX_EXPORT_PRODUCTS}). Export a selection instead.`,
        400,
      )
    }
  }

  const job = await createExportJobExclusive({
    siteId,
    source,
    mode,
    productsPlanned,
    productIds,
  })

  void executeExport(siteId, job._id).catch(async (error) => {
    console.error('product export: execute failed', siteId, String(job._id), error)
    await finalizeExportJob(job._id, {
      status: 'failed',
      errorMessage:
        error instanceof Error ? error.message : 'Export failed unexpectedly',
    })
  })

  return { job: serializeExportJob(job) }
}

export async function getProductExportJob(siteId: string, jobId: string) {
  const job = await getExportJob(siteId, jobId)
  return serializeExportJob(job)
}

export async function getActiveProductExportJob(siteId: string) {
  const job = await getActiveExportJob(siteId)
  return job ? serializeExportJob(job) : null
}

export async function getProductExportDownload(siteId: string, jobId: string) {
  const job = await getExportJob(siteId, jobId, { includeCsv: true })
  if (job.status !== 'completed' || !job.downloadReady) {
    throw serviceError('Export is not ready to download yet', 404)
  }
  const buffer = csvBufferFromJob(job)
  if (!buffer || buffer.length === 0) {
    throw serviceError('Export file is no longer available. Start a new export.', 404)
  }
  return {
    buffer,
    fileName: EXPORT_DOWNLOAD_FILENAME,
  }
}

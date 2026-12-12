import { Binary, ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import {
  EXPORT_CSV_RETENTION_MS,
  EXPORT_JOB_STALE_MS,
  EXPORT_RESUME_DOWNLOAD_MS,
  PRODUCT_EXPORT_JOBS,
} from './constants'

export type ProductExportJobStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'

export type ProductExportSource = 'published' | 'unpublished'
export type ProductExportMode = 'all' | 'selected'

export type ProductExportJobDoc = {
  _id: ObjectId
  siteId: string
  status: ProductExportJobStatus
  source: ProductExportSource
  mode: ProductExportMode
  productIds?: string[]
  createdAt: Date
  updatedAt: Date
  startedAt?: Date
  finishedAt?: Date
  totals: {
    productsPlanned: number
    productsExported: number
    rowCount: number
  }
  errorMessage?: string
  /** True when csvBytes are present and downloadable. */
  downloadReady?: boolean
  /** UTF-8 CSV bytes. Omitted from poll/active reads. */
  csvBytes?: Binary
}

const EXPORT_IN_PROGRESS =
  'An export is already in progress for this store. Wait for it to finish before starting another.'

/** Metadata reads never pull the CSV Binary into memory. */
const EXPORT_META_PROJECTION = { csvBytes: 0 } as const

async function expireStaleExportJobs(siteId: string) {
  const cutoff = new Date(Date.now() - EXPORT_JOB_STALE_MS)
  const now = moment().utc().toDate()
  await getDb()
    .collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
    .updateMany(
      {
        siteId,
        status: { $in: ['pending', 'processing'] },
        updatedAt: { $lte: cutoff },
      },
      {
        $set: {
          status: 'failed' satisfies ProductExportJobStatus,
          errorMessage: 'Export timed out. You can start a new export.',
          finishedAt: now,
          updatedAt: now,
          downloadReady: false,
        },
        $unset: { csvBytes: '', productIds: '' },
      },
    )
}

async function purgeExpiredCsvBytes(siteId: string) {
  const cutoff = new Date(Date.now() - EXPORT_CSV_RETENTION_MS)
  await getDb()
    .collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
    .updateMany(
      {
        siteId,
        status: 'completed',
        finishedAt: { $lte: cutoff },
        csvBytes: { $exists: true },
      },
      {
        $unset: { csvBytes: '' },
        $set: {
          downloadReady: false,
          updatedAt: moment().utc().toDate(),
        },
      },
    )
}

async function findActiveExportJob(siteId: string) {
  return getDb()
    .collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
    .findOne(
      {
        siteId,
        status: { $in: ['pending', 'processing'] },
      },
      { sort: { createdAt: 1 }, projection: EXPORT_META_PROJECTION },
    )
}

async function findRecentDownloadableExport(siteId: string) {
  const cutoff = new Date(Date.now() - EXPORT_RESUME_DOWNLOAD_MS)
  return getDb()
    .collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
    .findOne(
      {
        siteId,
        status: 'completed',
        downloadReady: true,
        finishedAt: { $gte: cutoff },
      },
      { sort: { finishedAt: -1 }, projection: EXPORT_META_PROJECTION },
    )
}

/** Expire stale jobs, then return a pending/processing export only. */
export async function getInFlightExportJob(siteId: string) {
  await expireStaleExportJobs(siteId)
  return findActiveExportJob(siteId)
}

/**
 * Expire stale jobs, then return an in-flight export, or a recently completed
 * downloadable export (so remount can finish the download).
 */
export async function getActiveExportJob(siteId: string) {
  const inFlight = await getInFlightExportJob(siteId)
  if (inFlight) return inFlight
  return findRecentDownloadableExport(siteId)
}

/**
 * Create a job only when this request wins the per-site active slot.
 * Concurrent inserts resolve by keeping the oldest job and failing the rest.
 */
export async function createExportJobExclusive(input: {
  siteId: string
  source: ProductExportSource
  mode: ProductExportMode
  productsPlanned: number
  productIds?: string[]
}): Promise<ProductExportJobDoc> {
  await expireStaleExportJobs(input.siteId)
  await purgeExpiredCsvBytes(input.siteId)

  const existing = await findActiveExportJob(input.siteId)
  if (existing) {
    throw serviceError(EXPORT_IN_PROGRESS, 409)
  }

  const now = moment().utc().toDate()
  const doc: Omit<ProductExportJobDoc, '_id'> & { _id?: ObjectId } = {
    siteId: input.siteId,
    status: 'pending',
    source: input.source,
    mode: input.mode,
    productIds: input.productIds,
    createdAt: now,
    updatedAt: now,
    totals: {
      productsPlanned: input.productsPlanned,
      productsExported: 0,
      rowCount: 0,
    },
  }
  const { insertedId } = await getDb()
    .collection(PRODUCT_EXPORT_JOBS)
    .insertOne(doc as ProductExportJobDoc)
  const job = { ...(doc as ProductExportJobDoc), _id: insertedId }

  const winner = await findActiveExportJob(input.siteId)
  if (!winner || !winner._id.equals(job._id)) {
    await finalizeExportJob(job._id, {
      status: 'failed',
      errorMessage: 'Another export started at the same time. Retry in a moment.',
    })
    throw serviceError(EXPORT_IN_PROGRESS, 409)
  }

  return job
}

/**
 * Load an export job. By default omits csvBytes (poll / execute).
 * Pass `includeCsv: true` for the download path.
 */
export async function getExportJob(
  siteId: string,
  jobId: string,
  options?: { includeCsv?: boolean },
) {
  if (!ObjectId.isValid(jobId)) {
    throw serviceError('Invalid job id', 400)
  }
  const includeCsv = Boolean(options?.includeCsv)
  const jobs = getDb().collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
  const projection = includeCsv ? undefined : EXPORT_META_PROJECTION
  let job = await jobs.findOne(
    { _id: new ObjectId(jobId), siteId },
    projection ? { projection } : undefined,
  )
  if (!job) {
    throw serviceError('Export job not found', 404)
  }
  if (includeCsv) return job

  const inFlight = job.status === 'pending' || job.status === 'processing'
  if (inFlight && job.updatedAt.getTime() <= Date.now() - EXPORT_JOB_STALE_MS) {
    await expireStaleExportJobs(siteId)
    job = await jobs.findOne(
      { _id: new ObjectId(jobId), siteId },
      { projection: EXPORT_META_PROJECTION },
    )
    if (!job) {
      throw serviceError('Export job not found', 404)
    }
  }
  return job
}

export async function markExportProcessing(jobId: ObjectId) {
  const now = moment().utc().toDate()
  await getDb()
    .collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
    .updateOne(
      { _id: jobId, status: 'pending' },
      {
        $set: {
          status: 'processing' satisfies ProductExportJobStatus,
          startedAt: now,
          updatedAt: now,
        },
      },
    )
}

export async function touchExportJob(
  jobId: ObjectId,
  patch?: { productsExported?: number; rowCount?: number },
) {
  const now = moment().utc().toDate()
  const $set: Record<string, unknown> = { updatedAt: now }
  if (typeof patch?.productsExported === 'number') {
    $set['totals.productsExported'] = patch.productsExported
  }
  if (typeof patch?.rowCount === 'number') {
    $set['totals.rowCount'] = patch.rowCount
  }
  await getDb()
    .collection<ProductExportJobDoc>(PRODUCT_EXPORT_JOBS)
    .updateOne(
      { _id: jobId, status: { $in: ['pending', 'processing'] } },
      { $set },
    )
}

export async function finalizeExportJob(
  jobId: ObjectId,
  patch: {
    status: Extract<ProductExportJobStatus, 'completed' | 'failed'>
    errorMessage?: string
    csvBytes?: Buffer
    productsExported?: number
    rowCount?: number
  },
) {
  const now = moment().utc().toDate()
  const $set: Record<string, unknown> = {
    status: patch.status,
    finishedAt: now,
    updatedAt: now,
  }
  if (patch.errorMessage !== undefined) $set.errorMessage = patch.errorMessage
  if (typeof patch.productsExported === 'number') {
    $set['totals.productsExported'] = patch.productsExported
  }
  if (typeof patch.rowCount === 'number') {
    $set['totals.rowCount'] = patch.rowCount
  }
  if (patch.csvBytes) {
    $set.csvBytes = new Binary(patch.csvBytes)
    $set.downloadReady = true
  } else {
    $set.downloadReady = false
  }

  await getDb().collection(PRODUCT_EXPORT_JOBS).updateOne(
    { _id: jobId },
    {
      $set,
      $unset: { productIds: '' },
    },
  )
}

export function csvBufferFromJob(job: ProductExportJobDoc): Buffer | null {
  if (!job.csvBytes) return null
  const raw = job.csvBytes.buffer
  return Buffer.isBuffer(raw) ? raw : Buffer.from(raw)
}

export function serializeExportJob(job: ProductExportJobDoc) {
  return {
    jobId: String(job._id),
    siteId: job.siteId,
    status: job.status,
    source: job.source,
    mode: job.mode,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    totals: job.totals,
    downloadReady: Boolean(job.downloadReady),
    errorMessage: job.errorMessage,
  }
}

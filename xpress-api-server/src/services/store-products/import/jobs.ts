import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import { IMPORT_JOB_STALE_MS, PRODUCT_IMPORT_JOBS } from './constants'
import type { NormalizedProductGroup } from './normalize-rows'

export type ProductImportJobStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'

export type ProductImportResultItem = {
  groupKey: string
  name: string
  handle: string
  productCode: string
  status: 'created' | 'failed'
  productId?: string
  message?: string
  sourceRowNumbers: number[]
}

export type ProductImportJobDoc = {
  _id: ObjectId
  siteId: string
  status: ProductImportJobStatus
  createdAt: Date
  updatedAt: Date
  startedAt?: Date
  finishedAt?: Date
  totals: {
    productsPlanned: number
    created: number
    failed: number
  }
  results: ProductImportResultItem[]
  errorMessage?: string
  /** Importable groups for in-process execute. Omitted from poll/active reads. */
  groups?: NormalizedProductGroup[]
}

const IMPORT_IN_PROGRESS =
  'An import is already in progress for this store. Wait for it to finish before starting another.'

/** Poll / active reads never pull stored groups into memory. */
const IMPORT_META_PROJECTION = { groups: 0 } as const

async function expireStaleImportJobs(siteId: string) {
  const cutoff = new Date(Date.now() - IMPORT_JOB_STALE_MS)
  const now = moment().utc().toDate()
  await getDb()
    .collection<ProductImportJobDoc>(PRODUCT_IMPORT_JOBS)
    .updateMany(
      {
        siteId,
        status: { $in: ['pending', 'processing'] },
        updatedAt: { $lte: cutoff },
      },
      {
        $set: {
          status: 'failed' satisfies ProductImportJobStatus,
          errorMessage: 'Import timed out. You can start a new import.',
          finishedAt: now,
          updatedAt: now,
        },
        $unset: { groups: '' },
      },
    )
}

async function findActiveImportJob(siteId: string) {
  return getDb()
    .collection<ProductImportJobDoc>(PRODUCT_IMPORT_JOBS)
    .findOne(
      {
        siteId,
        status: { $in: ['pending', 'processing'] },
      },
      { sort: { createdAt: 1 }, projection: IMPORT_META_PROJECTION },
    )
}

/** Expire stale jobs, then return any still-active import for the store. */
export async function getActiveImportJob(siteId: string) {
  await expireStaleImportJobs(siteId)
  return findActiveImportJob(siteId)
}

/**
 * Create a job only when this request wins the per-site active slot.
 * Concurrent inserts resolve by keeping the oldest job and failing the rest.
 */
export async function createImportJobExclusive(input: {
  siteId: string
  productsPlanned: number
  groups: NormalizedProductGroup[]
}): Promise<ProductImportJobDoc> {
  await expireStaleImportJobs(input.siteId)
  const existing = await findActiveImportJob(input.siteId)
  if (existing) {
    throw serviceError(IMPORT_IN_PROGRESS, 409)
  }

  const now = moment().utc().toDate()
  const doc: Omit<ProductImportJobDoc, '_id'> & { _id?: ObjectId } = {
    siteId: input.siteId,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
    totals: {
      productsPlanned: input.productsPlanned,
      created: 0,
      failed: 0,
    },
    results: [],
    groups: input.groups,
  }
  const { insertedId } = await getDb()
    .collection(PRODUCT_IMPORT_JOBS)
    .insertOne(doc as ProductImportJobDoc)
  const job = { ...(doc as ProductImportJobDoc), _id: insertedId }

  const winner = await findActiveImportJob(input.siteId)
  if (!winner || !winner._id.equals(job._id)) {
    await finalizeImportJob(job._id, {
      status: 'failed',
      errorMessage: 'Another import started at the same time. Retry in a moment.',
    })
    throw serviceError(IMPORT_IN_PROGRESS, 409)
  }

  return job
}

/**
 * Load an import job. By default omits groups (poll / active).
 * Pass `includeGroups: true` for execute.
 */
export async function getImportJob(
  siteId: string,
  jobId: string,
  options?: { includeGroups?: boolean },
) {
  if (!ObjectId.isValid(jobId)) {
    throw serviceError('Invalid job id', 400)
  }
  const includeGroups = Boolean(options?.includeGroups)
  const jobs = getDb().collection<ProductImportJobDoc>(PRODUCT_IMPORT_JOBS)
  const projection = includeGroups ? undefined : IMPORT_META_PROJECTION
  let job = await jobs.findOne(
    { _id: new ObjectId(jobId), siteId },
    projection ? { projection } : undefined,
  )
  if (!job) {
    throw serviceError('Import job not found', 404)
  }
  const inFlight = job.status === 'pending' || job.status === 'processing'
  if (inFlight && job.updatedAt.getTime() <= Date.now() - IMPORT_JOB_STALE_MS) {
    await expireStaleImportJobs(siteId)
    job = await jobs.findOne(
      { _id: new ObjectId(jobId), siteId },
      projection ? { projection } : undefined,
    )
    if (!job) {
      throw serviceError('Import job not found', 404)
    }
  }
  return job
}

export async function markImportProcessing(jobId: ObjectId) {
  const now = moment().utc().toDate()
  await getDb()
    .collection<ProductImportJobDoc>(PRODUCT_IMPORT_JOBS)
    .updateOne(
      { _id: jobId, status: 'pending' },
      {
        $set: {
          status: 'processing' satisfies ProductImportJobStatus,
          startedAt: now,
          updatedAt: now,
        },
      },
    )
}

export async function touchImportJob(jobId: ObjectId) {
  const now = moment().utc().toDate()
  await getDb()
    .collection<ProductImportJobDoc>(PRODUCT_IMPORT_JOBS)
    .updateOne(
      { _id: jobId, status: { $in: ['pending', 'processing'] } },
      { $set: { updatedAt: now } },
    )
}

export async function appendImportResult(
  jobId: ObjectId,
  result: ProductImportResultItem,
  createdInc: number,
  failedInc: number,
) {
  const now = moment().utc().toDate()
  await getDb()
    .collection<ProductImportJobDoc>(PRODUCT_IMPORT_JOBS)
    .updateOne(
      { _id: jobId, status: 'processing' },
      {
        $push: { results: result },
        $inc: { 'totals.created': createdInc, 'totals.failed': failedInc },
        $set: { updatedAt: now },
      },
    )
}

export async function finalizeImportJob(
  jobId: ObjectId,
  patch: {
    status: Extract<ProductImportJobStatus, 'completed' | 'failed'>
    errorMessage?: string
  },
) {
  const now = moment().utc().toDate()
  await getDb().collection(PRODUCT_IMPORT_JOBS).updateOne(
    { _id: jobId },
    {
      $set: {
        status: patch.status,
        errorMessage: patch.errorMessage,
        finishedAt: now,
        updatedAt: now,
      },
      $unset: { groups: '' },
    },
  )
}

export function serializeImportJob(job: ProductImportJobDoc) {
  return {
    jobId: String(job._id),
    siteId: job.siteId,
    status: job.status,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt,
    totals: job.totals,
    results: job.results,
    errorMessage: job.errorMessage,
  }
}

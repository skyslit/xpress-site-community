import { ObjectId } from 'mongodb'
import { getDb } from '../../../db'
import { serviceError } from '../schemas'
import { ExportCsvBuilder } from './build-csv'
import {
  EXPORT_BATCH_SIZE,
  EXPORT_TOO_LARGE_MESSAGE,
  exportCollectionName,
  MAX_EXPORT_CSV_BYTES,
  MAX_EXPORT_ROWS,
} from './constants'
import {
  finalizeExportJob,
  getExportJob,
  markExportProcessing,
  touchExportJob,
  type ProductExportJobDoc,
} from './jobs'
import {
  firstLinkedCategoryId,
  mapProductToExportRows,
  type ExportProductDoc,
} from './map-product-to-rows'

const EXPORT_PROJECTION = {
  _id: 1,
  siteId: 1,
  name: 1,
  slug: 1,
  description: 1,
  brand: 1,
  productCode: 1,
  price: 1,
  originalPrice: 1,
  stockCount: 1,
  hsnSacCode: 1,
  gstRate: 1,
  weightAndDimensions: 1,
  hasProductOptions: 1,
  productOptionTitle: 1,
  productOptions: 1,
  linkedCategories: 1,
  images: 1,
  imageOptions: 1,
  media: 1,
} as const

async function loadCategoryTitles(
  siteId: string,
  categoryIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(categoryIds.filter(Boolean))]
  const map = new Map<string, string>()
  if (unique.length === 0) return map

  const objectIds = unique
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id))
  if (objectIds.length === 0) return map

  const categories = await getDb()
    .collection('categories')
    .find(
      { siteId, _id: { $in: objectIds } },
      { projection: { title: 1 } },
    )
    .toArray()

  for (const category of categories) {
    const title =
      typeof category.title === 'string' ? category.title.trim() : ''
    if (title) map.set(String(category._id), title)
  }
  return map
}

async function* iterateProducts(
  siteId: string,
  job: ProductExportJobDoc,
): AsyncGenerator<ExportProductDoc[]> {
  const collection = getDb().collection(exportCollectionName(job.source))

  if (job.mode === 'selected') {
    const ids = (job.productIds ?? [])
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id))
    if (ids.length === 0) return

    for (let i = 0; i < ids.length; i += EXPORT_BATCH_SIZE) {
      const chunk = ids.slice(i, i + EXPORT_BATCH_SIZE)
      const docs = await collection
        .find(
          { siteId, _id: { $in: chunk } },
          { projection: EXPORT_PROJECTION },
        )
        .toArray()
      const byId = new Map(docs.map((doc) => [String(doc._id), doc as ExportProductDoc]))
      const ordered = chunk
        .map((id) => byId.get(String(id)))
        .filter((doc): doc is ExportProductDoc => Boolean(doc))
      if (ordered.length > 0) yield ordered
    }
    return
  }

  let lastId: ObjectId | null = null
  for (;;) {
    const filter: Record<string, unknown> = { siteId }
    if (lastId) filter._id = { $gt: lastId }
    const docs = (await collection
      .find(filter, { projection: EXPORT_PROJECTION })
      .sort({ _id: 1 })
      .limit(EXPORT_BATCH_SIZE)
      .toArray()) as ExportProductDoc[]
    if (docs.length === 0) break
    yield docs
    lastId = docs[docs.length - 1]._id as ObjectId
    if (docs.length < EXPORT_BATCH_SIZE) break
  }
}

export async function executeExport(siteId: string, jobId: ObjectId) {
  await markExportProcessing(jobId)
  const job = await getExportJob(siteId, String(jobId))

  try {
    const csv = new ExportCsvBuilder(MAX_EXPORT_CSV_BYTES, MAX_EXPORT_ROWS)
    let productsExported = 0

    for await (const batch of iterateProducts(siteId, job)) {
      const categoryIds = batch
        .map((doc) => firstLinkedCategoryId(doc))
        .filter((id): id is string => Boolean(id))
      const categoryTitles = await loadCategoryTitles(siteId, categoryIds)

      for (const doc of batch) {
        const categoryId = firstLinkedCategoryId(doc)
        const categoryTitle = categoryId
          ? (categoryTitles.get(categoryId) ?? '')
          : ''
        const productRows = mapProductToExportRows(siteId, doc, categoryTitle)
        for (const row of productRows) {
          if (!csv.tryAppendRow(row)) {
            throw serviceError(EXPORT_TOO_LARGE_MESSAGE, 400)
          }
        }
        productsExported += 1
      }

      await touchExportJob(jobId, {
        productsExported,
        rowCount: csv.dataRowCount,
      })
      // Let the event loop serve other requests between batches.
      await new Promise<void>((resolve) => setImmediate(resolve))
    }

    if (productsExported === 0) {
      await finalizeExportJob(jobId, {
        status: 'failed',
        errorMessage: 'No products found to export.',
        productsExported: 0,
        rowCount: 0,
      })
      return
    }

    await finalizeExportJob(jobId, {
      status: 'completed',
      csvBytes: csv.toBuffer(),
      productsExported,
      rowCount: csv.dataRowCount,
    })
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Export failed unexpectedly'
    console.error('product export: execute failed', siteId, String(jobId), error)
    await finalizeExportJob(jobId, {
      status: 'failed',
      errorMessage: message,
    })
  }
}

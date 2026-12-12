import { ObjectId } from 'mongodb'
import moment from 'moment'
import { getDb } from '../../../db'
import { uploadSiteFile } from '../../site-files'
import { createProduct } from '../create-product'
import { updateProductSlug } from '../update-product-slug'
import {
  appendImportResult,
  finalizeImportJob,
  getImportJob,
  markImportProcessing,
  touchImportJob,
  type ProductImportResultItem,
} from './jobs'
import { isImportFileId, kebabImportSlug, type NormalizedProductGroup } from './normalize-rows'

const MAX_IMAGE_BYTES = 15 * 1024 * 1024
const FETCH_TIMEOUT_MS = 15_000

function fileNameFromUrl(url: string): string {
  try {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() || '')
    if (name) return name
  } catch {
    // ignore
  }
  return 'import.webp'
}

async function downloadHttpsImage(url: string): Promise<Buffer | null> {
  try {
    if (new URL(url).protocol !== 'https:') return null
  } catch {
    return null
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'xpress-api' },
    })
    if (!response.ok) return null
    const length = Number(response.headers.get('content-length') || 0)
    if (length > MAX_IMAGE_BYTES) return null
    const buffer = Buffer.from(await response.arrayBuffer())
    if (buffer.byteLength > MAX_IMAGE_BYTES) return null
    return buffer
  } catch (error) {
    console.error('product import: image download failed', url, error)
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function siteFileExists(siteId: string, fileId: string): Promise<boolean> {
  const doc = await getDb()
    .collection('storage')
    .findOne({ _id: new ObjectId(fileId), siteId }, { projection: { _id: 1 } })
  return Boolean(doc)
}

async function ingestImageRefs(
  siteId: string,
  refs: string[],
  jobId: ObjectId,
): Promise<string[]> {
  const imageIds: string[] = []
  for (const ref of refs) {
    await touchImportJob(jobId)
    if (isImportFileId(ref)) {
      if (await siteFileExists(siteId, ref)) imageIds.push(ref)
      continue
    }
    const fileBuffer = await downloadHttpsImage(ref)
    if (!fileBuffer) continue
    try {
      const uploaded = await uploadSiteFile({
        siteId,
        fileName: fileNameFromUrl(ref),
        fileBuffer,
      })
      imageIds.push(uploaded.fileId)
    } catch (error) {
      console.error('product import: image upload failed', siteId, ref, error)
    }
  }
  return imageIds
}

function categoryNameCandidates(raw: string): string[] {
  const trimmed = raw.trim()
  if (!trimmed) return []
  const parts = trimmed.split('>').map((part) => part.trim()).filter(Boolean)
  const last = parts[parts.length - 1]
  const out = [trimmed]
  if (last && last.toLowerCase() !== trimmed.toLowerCase()) out.push(last)
  return out
}

function productOptionsForGroup(group: NormalizedProductGroup) {
  const hasOptions = group.hasProductOptions && group.productOptions.length > 0
  if (hasOptions) {
    return {
      hasProductOptions: true,
      productOptionTitle: group.productOptionTitle,
      productOptions: group.productOptions.map((opt) => ({
        slug: opt.slug || kebabImportSlug(opt.title) || 'option',
        title: opt.title,
        stock: opt.stock,
        inStock: opt.inStock,
      })),
    }
  }
  return {
    hasProductOptions: false,
    productOptionTitle: '',
    productOptions: [
      {
        slug: 'default',
        title: 'default',
        stock: group.stockCount,
        inStock: group.inStock,
      },
    ],
  }
}

async function loadCategoryByTitle(siteId: string) {
  const categories = await getDb()
    .collection('categories')
    .find({ siteId }, { projection: { title: 1 } })
    .toArray()
  const categoryByTitle = new Map<string, string>()
  for (const category of categories) {
    const title = typeof category.title === 'string' ? category.title.trim().toLowerCase() : ''
    if (title && !categoryByTitle.has(title)) categoryByTitle.set(title, String(category._id))
  }
  return categoryByTitle
}

async function attachCategory(
  siteId: string,
  productId: string,
  categoryName: string,
  categoryByTitle: Map<string, string>,
) {
  if (!categoryName.trim()) return
  let categoryId: string | null = null
  for (const name of categoryNameCandidates(categoryName)) {
    const id = categoryByTitle.get(name.toLowerCase())
    if (id) {
      categoryId = id
      break
    }
  }
  if (!categoryId || !ObjectId.isValid(categoryId)) return

  const now = moment().utc().toDate()
  try {
    await getDb().collection('categoryProducts').insertOne({
      siteId,
      categoryId,
      productId,
      createdAt: now,
      updatedAt: now,
    })
    await getDb()
      .collection('categories')
      .updateOne(
        { _id: ObjectId.createFromHexString(categoryId), siteId },
        { $inc: { productCount: 1 } },
      )
    await getDb()
      .collection('products')
      .updateOne(
        { _id: ObjectId.createFromHexString(productId), siteId },
        { $set: { linkedCategories: [{ categoryId }], updatedAt: now } },
      )
  } catch (error) {
    console.error('product import: category attach failed', siteId, productId, error)
  }
}

async function createImportedProduct(
  siteId: string,
  group: NormalizedProductGroup,
  categoryByTitle: Map<string, string>,
  jobId: ObjectId,
) {
  const plannedRefs = group.imageRefs
  const imageIds = await ingestImageRefs(siteId, plannedRefs, jobId)
  const options = productOptionsForGroup(group)

  const created = await createProduct(siteId, {
    name: group.name.trim(),
    price: group.price,
    description: group.description.trim(),
    originalPrice: group.originalPrice,
    brand: group.brand.trim(),
    productCode: group.productCode.trim(),
    images: imageIds,
    imageOptions: imageIds.map((imageId) => ({ imageId, fitMode: 'cover' as const })),
    media: imageIds.map((imageId) => ({
      kind: 'image' as const,
      imageId,
      fitMode: 'cover' as const,
    })),
    inStock: group.inStock,
    stockCount: group.stockCount,
    gstRate: group.gstRate ?? 0,
    hsnSacCode: group.hsnSacCode,
    weightAndDimensions: group.weightAndDimensions,
    ...options,
  })

  const productId = String(created._id)
  const handleSlug = kebabImportSlug(group.handle)
  if (handleSlug && /^[a-z0-9-]+$/.test(handleSlug)) {
    try {
      await updateProductSlug(siteId, { productId, slug: handleSlug })
    } catch {
      // Keep the slug createProduct generated from the name.
    }
  }

  if (group.category) {
    await attachCategory(siteId, productId, group.category, categoryByTitle)
  }

  return {
    productId,
    imagesPlanned: plannedRefs.length,
    imagesAttached: imageIds.length,
  }
}

export async function executeImport(siteId: string, jobId: ObjectId) {
  await markImportProcessing(jobId)
  const job = await getImportJob(siteId, String(jobId), { includeGroups: true })
  if (job.status !== 'processing') return

  const groups = job.groups ?? []
  if (groups.length === 0) {
    await finalizeImportJob(jobId, {
      status: 'failed',
      errorMessage: 'Import job has no products to create',
    })
    return
  }

  const categoryByTitle = await loadCategoryByTitle(siteId)

  try {
    for (const group of groups) {
      const base: ProductImportResultItem = {
        groupKey: group.groupKey,
        name: group.name,
        handle: group.handle,
        productCode: group.productCode,
        status: 'failed',
        sourceRowNumbers: group.sourceRowNumbers,
      }

      try {
        const created = await createImportedProduct(siteId, group, categoryByTitle, jobId)
        const result: ProductImportResultItem = {
          ...base,
          status: 'created',
          productId: created.productId,
        }
        if (created.imagesPlanned > created.imagesAttached) {
          result.message = `Created with ${created.imagesAttached} of ${created.imagesPlanned} images`
        }
        await appendImportResult(jobId, result, 1, 0)
      } catch (error) {
        await appendImportResult(
          jobId,
          {
            ...base,
            status: 'failed',
            message: error instanceof Error ? error.message : 'Failed to create product',
          },
          0,
          1,
        )
      }

      // Let the event loop serve other requests between products.
      await new Promise<void>((resolve) => setImmediate(resolve))
    }

    await finalizeImportJob(jobId, { status: 'completed' })
  } catch (error) {
    console.error('product import: job interrupted', siteId, String(jobId), error)
    await finalizeImportJob(jobId, {
      status: 'failed',
      errorMessage: error instanceof Error ? error.message : 'Import failed unexpectedly',
    })
  }
}

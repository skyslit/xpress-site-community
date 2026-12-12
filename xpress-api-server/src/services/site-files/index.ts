import { extname } from 'node:path'
import { ObjectId } from 'mongodb'
import convert from 'heic-convert'
import moment from 'moment'
import sharp from 'sharp'
import { xpressQueue } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import {
  getMediaBucketLabel,
  getMediaStorage,
  isStorageNotFoundError,
  type ObjectStore,
} from '../../lib/storage'
import {
  adjustSiteMediaUsage,
  assertMediaQuota,
} from '../site-media-quota'
import { serviceError } from './schemas'

/** Shared template assets use `defl-{objectId}` and live under siteId `default-images`. */
function resolveStorageLookup(fileId: string, siteId: string) {
  if (fileId.startsWith('defl-')) {
    return {
      siteId: 'default-images',
      fileId: fileId.slice('defl-'.length),
      sourceFileId: fileId,
    }
  }
  return { siteId, fileId, sourceFileId: fileId }
}

function mediaStorage(): ObjectStore {
  try {
    return getMediaStorage()
  } catch (error) {
    console.error('Site media storage is not configured:', error)
    throw serviceError('Site media bucket is not configured', 500)
  }
}

async function prepareImageBuffer(input: Buffer): Promise<Buffer> {
  // Same ftyp/HEIC sniff as xpress-web-app — sharp prebuilds lack HEVC.
  const isHeic =
    input.length >= 8 &&
    input[4] === 0x66 &&
    input[5] === 0x74 &&
    input[6] === 0x79 &&
    input[7] === 0x70

  const compatible = isHeic
    ? Buffer.from(
        await convert({
          buffer: input,
          format: 'JPEG',
          quality: 1,
        }),
      )
    : input

  return sharp(compatible).rotate().webp({ quality: 85 }).toBuffer()
}

export type UploadSiteFileInput = {
  siteId: string
  fileName: string
  fileBuffer: Buffer
  ghostImage?: boolean
  originalImageId?: string | null
}

/** Uploads a site asset to the media bucket and records it in `storage`. */
export async function uploadSiteFile(input: UploadSiteFileInput): Promise<{
  fileId: string
  fileName: string
}> {
  const {
    siteId,
    fileName,
    fileBuffer,
    ghostImage = false,
    originalImageId = null,
  } = input
  const storageCollection = getDb().collection('storage')
  const storage = mediaStorage()
  const bucketName = getMediaBucketLabel()

  if (ghostImage) {
    if (!originalImageId) {
      throw serviceError('A valid originalImageId is required for ghost uploads', 400)
    }
    const originalLookup = resolveStorageLookup(originalImageId, siteId)
    if (!ObjectId.isValid(originalLookup.fileId)) {
      throw serviceError('A valid originalImageId is required for ghost uploads', 400)
    }
    const original = await storageCollection.findOne({
      _id: new ObjectId(originalLookup.fileId),
      siteId: originalLookup.siteId,
    })
    if (!original) {
      throw serviceError('Original image not found for this site', 404)
    }
  }

  const processed = await prepareImageBuffer(fileBuffer)
  await assertMediaQuota(siteId, processed.length)

  const { insertedId } = await storageCollection.insertOne({
    siteId,
    generatedBy: 'human',
    bytes: processed.length,
    fileKey: null,
    fileName,
    imageInfo: { width: 0, height: 0, type: extname(fileName) },
    internalBucketName: bucketName,
    partial: true,
    partialImageIndex: 0,
    uploadedAt: moment().utc().toDate(),
    contentType: 'image/webp',
    ghostImage,
    originalImageId: ghostImage ? originalImageId : null,
    compressed: true,
    compressedAt: moment().utc().toDate(),
    tags: ['minified'],
  })
  await adjustSiteMediaUsage(siteId, 'images', {
    bytes: processed.length,
    count: 1,
  })

  const fileId = String(insertedId)
  const fileKey = `${siteId}/${fileId}`

  try {
    await storage.put(fileKey, processed, {
      contentType: 'image/webp',
      publicRead: true,
    })

    await storageCollection.updateOne(
      { _id: insertedId },
      {
        $set: {
          fileKey,
          partial: false,
          sizeInfo: [{ size: 'x1400', bytes: processed.length }],
        },
      },
    )

    try {
      const job = await xpressQueue.createJob(
        siteId,
        'optimise-image',
        JSON.stringify({ items: [{ siteId, fileId }] }),
        3,
      )
      await xpressQueue.pushToQueue('optimise-image', job)
    } catch (queueError) {
      console.warn('optimise-image queue enqueue failed:', queueError)
    }

    return { fileId, fileName }
  } catch (error) {
    const rolledBack = await storageCollection
      .deleteOne({ _id: insertedId })
      .catch(() => null)
    if (rolledBack && rolledBack.deletedCount > 0) {
      await adjustSiteMediaUsage(siteId, 'images', {
        bytes: -processed.length,
        count: -1,
      })
    }
    await storage.delete(fileKey).catch(() => undefined)
    console.error('Error uploading site file:', error)
    throw serviceError('Failed to upload file', 500)
  }
}

export async function getSiteFileBytes(input: {
  siteId: string
  fileId: string
  forCrop?: boolean
}): Promise<{ bytes: Buffer; contentType: string; sourceFileId: string }> {
  const { siteId, fileId, forCrop = false } = input
  const storage = getDb().collection('storage')

  let lookup = resolveStorageLookup(fileId, siteId)
  let record = await storage.findOne({
    _id: new ObjectId(lookup.fileId),
    siteId: lookup.siteId,
  })
  if (!record) {
    throw serviceError('File not found', 404)
  }

  let sourceFileId = lookup.sourceFileId
  if (forCrop && record.ghostImage) {
    const originalImageId =
      typeof record.originalImageId === 'string' ? record.originalImageId : ''
    if (!originalImageId) {
      throw serviceError('Original image missing for cropped file', 404)
    }
    lookup = resolveStorageLookup(originalImageId, siteId)
    if (!ObjectId.isValid(lookup.fileId)) {
      throw serviceError('Original image missing for cropped file', 404)
    }
    const original = await storage.findOne({
      _id: new ObjectId(lookup.fileId),
      siteId: lookup.siteId,
    })
    if (!original) {
      throw serviceError('Original image not found', 404)
    }
    record = original
    sourceFileId = lookup.sourceFileId
  }

  const fileKey =
    typeof record.fileKey === 'string' && record.fileKey
      ? record.fileKey
      : `${lookup.siteId}/${lookup.fileId}`

  try {
    let bytes: Buffer
    try {
      bytes = await mediaStorage().getBuffer(fileKey)
    } catch (error) {
      if (isStorageNotFoundError(error)) {
        throw serviceError('File content missing', 404)
      }
      throw error
    }
    return {
      bytes,
      contentType:
        typeof record.contentType === 'string' && record.contentType
          ? record.contentType
          : 'image/webp',
      sourceFileId,
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error) throw error
    console.error('Error reading site file:', error)
    throw serviceError('Failed to read file', 500)
  }
}

export type ListSiteFilesInput = {
  siteId: string
  page: number
  limit: number
}

export async function listSiteFiles(input: ListSiteFilesInput) {
  const { siteId, page, limit } = input
  const storageCollection = getDb().collection('storage')
  const filter = { siteId, ghostImage: { $ne: true } }
  const skip = (page - 1) * limit

  const totalCount = await storageCollection.countDocuments(filter)
  const totalPages = Math.ceil(totalCount / limit)

  const files = await storageCollection
    .find(filter)
    .sort({ uploadedAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray()

  const mainIds = files.map((file) => String(file._id))
  const cropStatsByOriginal = new Map<string, { count: number; bytes: number }>()

  if (mainIds.length > 0) {
    const cropStats = await storageCollection
      .aggregate<{ _id: string; count: number; bytes: number }>([
        {
          $match: {
            siteId,
            ghostImage: true,
            originalImageId: { $in: mainIds },
          },
        },
        {
          $group: {
            _id: '$originalImageId',
            count: { $sum: 1 },
            bytes: { $sum: { $ifNull: ['$bytes', 0] } },
          },
        },
      ])
      .toArray()

    for (const row of cropStats) {
      cropStatsByOriginal.set(String(row._id), {
        count: row.count,
        bytes: row.bytes,
      })
    }
  }

  return {
    files: files.map((file) => {
      const id = String(file._id)
      const ownBytes = file.bytes ?? 0
      const cropStats = cropStatsByOriginal.get(id)
      return {
        id,
        fileName: file.fileName,
        fileKey: file.fileKey ?? null,
        contentType: file.contentType,
        bytes: ownBytes,
        imageInfo: file.imageInfo,
        uploadedAt: file.uploadedAt,
        generatedBy: file.generatedBy,
        partial: Boolean(file.partial),
        cropCount: cropStats?.count ?? 0,
        totalBytes: ownBytes + (cropStats?.bytes ?? 0),
      }
    }),
    count: files.length,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

export type ListSiteFileCropsInput = {
  siteId: string
  fileId: string
}

/** Lists ghost/cropped variants for a main (non-ghost) site file. */
export async function listSiteFileCrops(input: ListSiteFileCropsInput) {
  const { siteId, fileId } = input
  const storageCollection = getDb().collection('storage')

  const main = await storageCollection.findOne({
    _id: new ObjectId(fileId),
    siteId,
    ghostImage: { $ne: true },
  })
  if (!main) {
    throw serviceError('File not found', 404)
  }

  const crops = await storageCollection
    .find({
      siteId,
      ghostImage: true,
      originalImageId: fileId,
    })
    .sort({ uploadedAt: -1 })
    .toArray()

  return {
    files: crops.map((file) => ({
      id: String(file._id),
      fileName: file.fileName,
      bytes: file.bytes ?? 0,
    })),
  }
}

export async function deleteSiteFile(input: {
  siteId: string
  fileId: string
}): Promise<void> {
  const { siteId, fileId } = input
  const storage = mediaStorage()
  const fileKey = `${siteId}/${fileId}`
  const storageCollection = getDb().collection('storage')

  if (!ObjectId.isValid(fileId)) {
    throw serviceError('Invalid file id', 400)
  }

  const existing = await storageCollection.findOne(
    { _id: new ObjectId(fileId), siteId },
    { projection: { bytes: 1 } },
  )
  if (!existing) {
    return
  }

  const billedBytes =
    typeof existing.bytes === 'number' && Number.isFinite(existing.bytes)
      ? existing.bytes
      : 0

  await storage.deleteMany([
    fileKey,
    `${fileKey}_x700`,
    `${fileKey}_x450`,
    `${fileKey}_x450_gs`,
  ])

  const deleted = await storageCollection.deleteOne({
    _id: new ObjectId(fileId),
    siteId,
  })
  if (deleted.deletedCount === 0) return

  await adjustSiteMediaUsage(siteId, 'images', {
    bytes: -billedBytes,
    count: -1,
  })
}

export type DeleteSiteFilesInput = {
  siteId: string
  fileIds: string[]
  includeCrops?: boolean
}

/** Deletes one or more site files; optionally cascades ghost crops for mains. */
export async function deleteSiteFiles(input: DeleteSiteFilesInput) {
  const { siteId, includeCrops = false } = input
  const uniqueIds = [...new Set(input.fileIds)]
  const storageCollection = getDb().collection('storage')

  const objectIds = uniqueIds
    .filter((id) => ObjectId.isValid(id))
    .map((id) => new ObjectId(id))

  if (objectIds.length === 0) {
    throw serviceError('No valid file ids provided', 400)
  }

  const records = await storageCollection
    .find({
      siteId,
      _id: { $in: objectIds },
    })
    .project({ _id: 1, ghostImage: 1 })
    .toArray()

  const idsToDelete = new Set(records.map((record) => String(record._id)))
  const mainIds = records
    .filter((record) => record.ghostImage !== true)
    .map((record) => String(record._id))

  if (mainIds.length > 0) {
    const crops = await storageCollection
      .find({
        siteId,
        ghostImage: true,
        originalImageId: { $in: mainIds },
      })
      .project({ _id: 1 })
      .toArray()

    if (includeCrops) {
      for (const crop of crops) {
        idsToDelete.add(String(crop._id))
      }
    } else {
      for (const crop of crops) {
        if (!idsToDelete.has(String(crop._id))) {
          throw serviceError(
            'Cannot delete the original while cropped versions still exist. Delete the crops first, or delete all.',
            400,
          )
        }
      }
    }
  }

  const deleteIds = [...idsToDelete]
  await Promise.all(
    deleteIds.map((fileId) => deleteSiteFile({ siteId, fileId })),
  )

  return { deletedCount: deleteIds.length }
}

export async function searchStockPhotos(query: string): Promise<unknown> {
  const apiKey = process.env.PEXELS_API_KEY
  if (!apiKey) {
    throw serviceError('PEXELS_API_KEY is not configured on the server', 500)
  }

  const trimmed = query.trim()
  if (!trimmed) {
    throw serviceError("Missing required 'query' parameter", 400)
  }

  const upstreamUrl = new URL('https://api.pexels.com/v1/search')
  upstreamUrl.searchParams.set('query', trimmed)
  upstreamUrl.searchParams.set('orientation', 'landscape')
  upstreamUrl.searchParams.set('size', 'medium')
  upstreamUrl.searchParams.set('per_page', '60')

  const upstreamResponse = await fetch(upstreamUrl.toString(), {
    method: 'GET',
    headers: { Authorization: apiKey },
  })

  if (!upstreamResponse.ok) {
    const text = await upstreamResponse.text()
    throw serviceError(
      `Pexels API error: ${upstreamResponse.status} ${text}`,
      upstreamResponse.status >= 400 && upstreamResponse.status < 600
        ? upstreamResponse.status
        : 502,
    )
  }

  return upstreamResponse.json()
}

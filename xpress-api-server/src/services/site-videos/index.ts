import { ObjectId } from 'mongodb'
import moment from 'moment'
import { xpressQueue } from '@skyslit/xpress-defense'
import { getDb } from '../../db'
import { getMediaStorage, type ObjectStore } from '../../lib/storage'
import { createMediaUploadUrl } from '../../lib/storage/upload-url'
import {
  emptyRenditions,
  extensionFromFileName,
  MAX_VIDEO_BYTES,
  UPLOADING_STALE_MS,
  VIDEO_STATUS,
  videoCdnUrl,
} from './constants'
import {
  adjustSiteMediaUsage,
  assertMediaQuota,
  assertVideoUploadAllowed,
} from '../site-media-quota'
import { serviceError } from './schemas'

function mediaStorage(): ObjectStore {
  try {
    return getMediaStorage()
  } catch (error) {
    console.error('Site media storage is not configured:', error)
    throw serviceError('Site media bucket is not configured', 500)
  }
}

async function cleanupStaleUploadingVideos(siteId: string) {
  const videos = getDb().collection('videos')
  const cutoff = new Date(Date.now() - UPLOADING_STALE_MS)
  const stale = await videos
    .find(
      {
        siteId,
        status: VIDEO_STATUS.uploading,
        createdAt: { $lte: cutoff },
      },
      { projection: { _id: 1, totalBytes: 1 } },
    )
    .limit(25)
    .toArray()

  for (const doc of stale) {
    const videoId = String(doc._id)
    const billedBytes =
      typeof doc.totalBytes === 'number' && Number.isFinite(doc.totalBytes)
        ? doc.totalBytes
        : 0
    try {
      await deleteVideoPrefix(siteId, videoId)
    } catch (error) {
      console.error('Failed to GC stale video R2 prefix', siteId, videoId, error)
    }
    const deleted = await videos.deleteOne({
      _id: doc._id,
      siteId,
      status: VIDEO_STATUS.uploading,
    })
    if (deleted.deletedCount > 0) {
      await adjustSiteMediaUsage(siteId, 'videos', {
        bytes: -billedBytes,
        count: -1,
      })
    }
  }
}

type VideoDoc = {
  _id: ObjectId
  siteId: string
  createdBy: string | null
  status: string
  fileName: string
  originalKey: string
  originalSize: number
  mimeType: string
  originalExt: string
  durationSeconds: number | null
  width: number | null
  height: number | null
  hasAudio: boolean | null
  renditions: Record<
    string,
    { status: string; key: string | null; bytes?: number | null }
  >
  thumbnailKey: string | null
  thumbnailSize?: number | null
  totalBytes: number
  errorMessage: string | null
  attemptCount: number
  processingLockId?: string | null
  processingLockExpiresAt?: Date | null
  createdAt: Date
  updatedAt: Date
  completedAt: Date | null
}

function mapVideo(doc: VideoDoc) {
  const renditions: Record<
    string,
    {
      status: string
      url: string | null
      bytes: number | null
    }
  > = {}
  for (const [name, r] of Object.entries(doc.renditions ?? {})) {
    renditions[name] = {
      status: r.status ?? 'pending',
      url: videoCdnUrl(r.key),
      bytes: typeof r.bytes === 'number' ? r.bytes : null,
    }
  }

  return {
    id: String(doc._id),
    siteId: doc.siteId,
    fileName: doc.fileName,
    status: doc.status,
    mimeType: doc.mimeType,
    originalSize: doc.originalSize,
    totalBytes: doc.totalBytes,
    originalExt: doc.originalExt,
    originalUrl: videoCdnUrl(doc.originalKey),
    durationSeconds: doc.durationSeconds,
    width: doc.width,
    height: doc.height,
    hasAudio: doc.hasAudio,
    renditions,
    thumbnailUrl: videoCdnUrl(doc.thumbnailKey),
    thumbnailSize: doc.thumbnailSize ?? null,
    errorMessage: doc.errorMessage,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    completedAt: doc.completedAt,
  }
}

async function deleteVideoPrefix(siteId: string, videoId: string) {
  await mediaStorage().deletePrefix(`${siteId}/videos/${videoId}/`)
}

export async function deleteAllSiteVideos(siteId: string) {
  const videos = getDb().collection('videos')
  const docs = await videos
    .find({ siteId }, { projection: { _id: 1, totalBytes: 1 } })
    .toArray()

  let billedBytes = 0
  for (const doc of docs) {
    const videoId = String(doc._id)
    if (typeof doc.totalBytes === 'number' && Number.isFinite(doc.totalBytes)) {
      billedBytes += doc.totalBytes
    }
    try {
      await deleteVideoPrefix(siteId, videoId)
    } catch (error) {
      console.error('Failed to delete video R2 prefix', siteId, videoId, error)
      await getDb().collection('failed_deletions').insertOne({
        siteId,
        type: 'video-deletion',
        videoId,
        error,
      })
    }
  }

  await videos.deleteMany({ siteId })
  if (docs.length > 0) {
    await adjustSiteMediaUsage(siteId, 'videos', {
      bytes: -billedBytes,
      count: -docs.length,
    })
  }
}

export async function deleteSiteVideo(input: {
  siteId: string
  videoId: string
}) {
  const { siteId, videoId } = input
  if (!ObjectId.isValid(videoId)) {
    throw serviceError('Invalid video id', 400)
  }

  const videos = getDb().collection('videos')
  const doc = (await videos.findOne({
    _id: new ObjectId(videoId),
    siteId,
  })) as VideoDoc | null
  if (!doc) {
    throw serviceError('Video not found', 404)
  }

  if (doc.status === VIDEO_STATUS.processing) {
    throw serviceError(
      'Video is still processing. Try again when processing finishes or fails.',
      409,
    )
  }

  try {
    await deleteVideoPrefix(siteId, videoId)
  } catch (error) {
    console.error('Failed to delete video R2 prefix', siteId, videoId, error)
    await getDb().collection('failed_deletions').insertOne({
      siteId,
      type: 'video-deletion',
      videoId,
      error,
      createdAt: moment().utc().toDate(),
    })
    throw serviceError('Failed to delete video from storage', 500)
  }

  const deleted = await videos.deleteOne({
    _id: new ObjectId(videoId),
    siteId,
  })
  if (deleted.deletedCount === 0) {
    return { deleted: true as const, videoId }
  }

  const billedBytes =
    typeof doc.totalBytes === 'number' && Number.isFinite(doc.totalBytes)
      ? doc.totalBytes
      : 0
  await adjustSiteMediaUsage(siteId, 'videos', {
    bytes: -billedBytes,
    count: -1,
  })
  return { deleted: true as const, videoId }
}

export type CreateUploadUrlInput = {
  siteId: string
  fileName: string
  mimeType: string
  sizeBytes: number
  createdBy?: string | null
}

export async function createVideoUploadUrl(input: CreateUploadUrlInput) {
  const { siteId, fileName, mimeType, sizeBytes, createdBy = null } = input
  mediaStorage()
  const videos = getDb().collection('videos')

  await cleanupStaleUploadingVideos(siteId)
  await assertVideoUploadAllowed(siteId)
  await assertMediaQuota(siteId, sizeBytes)

  const now = moment().utc().toDate()
  const originalExt = extensionFromFileName(fileName, mimeType)

  const { insertedId } = await videos.insertOne({
    siteId,
    createdBy,
    status: VIDEO_STATUS.uploading,
    fileName,
    originalKey: null,
    originalSize: sizeBytes,
    totalBytes: sizeBytes,
    mimeType,
    originalExt,
    durationSeconds: null,
    width: null,
    height: null,
    hasAudio: null,
    renditions: emptyRenditions(),
    thumbnailKey: null,
    thumbnailSize: null,
    errorMessage: null,
    attemptCount: 0,
    processingLockId: null,
    processingLockExpiresAt: null,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
  })
  await adjustSiteMediaUsage(siteId, 'videos', {
    bytes: sizeBytes,
    count: 1,
  })

  const videoId = String(insertedId)
  const originalKey = `${siteId}/videos/${videoId}/original.${originalExt}`

  try {
    await videos.updateOne(
      { _id: insertedId },
      { $set: { originalKey, updatedAt: moment().utc().toDate() } },
    )

    const uploadUrl = await createMediaUploadUrl({
      key: originalKey,
      contentType: mimeType,
      contentLength: sizeBytes,
      expiresInSeconds: 15 * 60,
    })

    return {
      videoId,
      uploadUrl,
      headers: { 'Content-Type': mimeType },
    }
  } catch (error) {
    const rolledBack = await videos
      .deleteOne({ _id: insertedId })
      .catch(() => null)
    if (rolledBack && rolledBack.deletedCount > 0) {
      await adjustSiteMediaUsage(siteId, 'videos', {
        bytes: -sizeBytes,
        count: -1,
      })
    }
    throw error
  }
}

export async function completeVideoUpload(input: {
  siteId: string
  videoId: string
}) {
  const { siteId, videoId } = input
  if (!ObjectId.isValid(videoId)) {
    throw serviceError('Invalid video id', 400)
  }

  const videos = getDb().collection('videos')
  const doc = (await videos.findOne({
    _id: new ObjectId(videoId),
    siteId,
  })) as VideoDoc | null

  if (!doc) {
    throw serviceError('Video not found', 404)
  }
  if (!doc.originalKey) {
    throw serviceError('Video original key is missing', 400)
  }

  if (
    doc.status === VIDEO_STATUS.processing ||
    doc.status === VIDEO_STATUS.ready
  ) {
    return mapVideo(doc)
  }

  if (
    doc.status !== VIDEO_STATUS.uploading &&
    doc.status !== VIDEO_STATUS.failed
  ) {
    throw serviceError(
      `Video cannot be completed from status "${doc.status}"`,
      400,
    )
  }

  let head
  try {
    head = await mediaStorage().head(doc.originalKey)
  } catch (error: any) {
    if (error && typeof error === 'object' && 'status' in error) throw error
    console.error('HeadObject failed for video complete:', error)
    throw serviceError('Failed to verify uploaded video', 500)
  }
  if (!head) {
    throw serviceError('Uploaded video object not found in storage', 400)
  }

  const contentLength = head.size
  if (contentLength <= 0) {
    throw serviceError('Uploaded video object is empty', 400)
  }
  if (contentLength > MAX_VIDEO_BYTES) {
    throw serviceError('Video too large (max 100MB)', 400)
  }
  if (contentLength !== doc.originalSize) {
    throw serviceError(
      'Uploaded video size does not match the declared upload size',
      400,
    )
  }

  const now = moment().utc().toDate()
  await videos.updateOne(
    { _id: doc._id },
    {
      $set: {
        status: VIDEO_STATUS.processing,
        renditions: emptyRenditions(),
        thumbnailKey: null,
        thumbnailSize: null,
        errorMessage: null,
        processingLockId: null,
        processingLockExpiresAt: null,
        updatedAt: now,
        completedAt: null,
      },
    },
  )

  try {
    const job = await xpressQueue.createJob(
      siteId,
      'optimise-video',
      JSON.stringify({ items: [{ siteId, videoId }] }),
      3,
    )
    await xpressQueue.pushToQueue('optimise-video', job)
  } catch (queueError) {
    console.error('optimise-video queue enqueue failed:', queueError)
    await videos.updateOne(
      { _id: doc._id },
      {
        $set: {
          status: VIDEO_STATUS.failed,
          errorMessage: 'Failed to enqueue video processing',
          updatedAt: moment().utc().toDate(),
        },
      },
    )
    throw serviceError('Failed to enqueue video processing', 500)
  }

  return mapVideo({
    ...doc,
    status: VIDEO_STATUS.processing,
    renditions: emptyRenditions(),
    thumbnailKey: null,
    errorMessage: null,
    updatedAt: now,
    completedAt: null,
  })
}

export async function listSiteVideos(input: {
  siteId: string
  page: number
  limit: number
}) {
  const { siteId, page, limit } = input
  const videos = getDb().collection('videos')
  const filter = { siteId }
  const skip = (page - 1) * limit
  const totalCount = await videos.countDocuments(filter)
  const totalPages = Math.ceil(totalCount / limit) || 1

  const docs = (await videos
    .find(filter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .toArray()) as VideoDoc[]

  return {
    videos: docs.map(mapVideo),
    count: docs.length,
    pagination: {
      currentPage: page,
      totalPages,
      totalCount,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  }
}

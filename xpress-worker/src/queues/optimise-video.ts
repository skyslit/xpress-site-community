import { xpressQueue } from '@skyslit/xpress-defense'
import path from 'path'
import fs from 'fs-extra'
import { createWriteStream } from 'fs'
import { pipeline } from 'stream/promises'
import { ObjectId } from 'mongodb'
import Cloudflare from 'cloudflare'
import { getDb } from '../core/db'
import { adjustSiteMediaUsage } from '../lib/site-media-usage'
import { getMediaStorage, isLocalStorage, publicAssetUrl } from '../lib/storage'
import {
  encodeMp4Rendition,
  ffprobeVideo,
  generateThumbnail,
  NonRetryableVideoError,
} from '../lib/ffmpeg'

const MAX_VIDEO_BYTES = 100 * 1024 * 1024
const MAX_DURATION_SECONDS = 90
const LOCK_TTL_MS = 20 * 60 * 1000
const RENDITION_TIERS = [
  { name: '480p', height: 480, file: '480.mp4', forceMute: false },
  { name: '720p', height: 720, file: '720.mp4', forceMute: false },
  { name: '480p-muted', height: 480, file: '480-muted.mp4', forceMute: true },
  { name: '720p-muted', height: 720, file: '720-muted.mp4', forceMute: true },
] as const

// Media storage is S3 (BUCKET_*) or the local store; misconfiguration fails here at startup.
getMediaStorage()

// CDN purge only applies to the S3 + Cloudflare setup.
const cfClient =
  !isLocalStorage('media') && process.env.CLOUDFLARE_API_TOKEN && process.env.CLOUDFLARE_ZONE_ID
    ? new Cloudflare({ apiToken: process.env.CLOUDFLARE_API_TOKEN })
    : null

const OptimiseVideoQueue = new xpressQueue.Queue('optimise-video')

function videos() {
  return getDb().collection('videos')
}

function workDirFor(videoId: string) {
  const root =
    process.env.VIDEO_TMP_DIR ||
    (fs.existsSync('/app/tmp') ? '/app/tmp' : path.join(process.cwd(), 'tmp'))
  return path.join(root, 'optimise-video', videoId)
}

async function downloadOriginal(key: string, destPath: string) {
  await fs.ensureDir(path.dirname(destPath))

  const storage = getMediaStorage()
  const head = await storage.head(key)
  if (!head) {
    throw new NonRetryableVideoError('Original video object not found')
  }

  const contentLength = head.size
  if (contentLength <= 0) {
    throw new NonRetryableVideoError('Original video object is empty')
  }
  if (contentLength > MAX_VIDEO_BYTES) {
    throw new NonRetryableVideoError('Video too large (max 100MB)')
  }

  await pipeline(
    await storage.getStream(key),
    createWriteStream(destPath),
  )

  return contentLength
}

async function uploadFile(key: string, filePath: string, contentType: string) {
  await getMediaStorage().put(key, fs.createReadStream(filePath), {
    contentType,
  })
}

async function purgeVideoCache(keys: string[]) {
  if (!cfClient || !process.env.CLOUDFLARE_ZONE_ID || !process.env.BASE_DOMAIN) {
    return
  }
  try {
    await cfClient.cache.purge({
      zone_id: process.env.CLOUDFLARE_ZONE_ID,
      files: keys.map((key) => publicAssetUrl(key)),
    })
  } catch (e) {
    console.error('Error purging video cache', e)
  }
}

async function markVideoFailed(videoId: string, message: string) {
  await videos().updateOne(
    { _id: ObjectId.createFromHexString(videoId) },
    {
      $set: {
        status: 'failed',
        errorMessage: message,
        processingLockId: null,
        processingLockExpiresAt: null,
        updatedAt: new Date(),
      },
    },
  )
}

async function claimVideo(siteId: string, videoId: string, lockId: string) {
  const now = new Date()
  const objectId = ObjectId.createFromHexString(videoId)

  return videos().findOneAndUpdate(
    {
      _id: objectId,
      siteId,
      status: { $ne: 'ready' },
      $or: [
        { processingLockId: null },
        { processingLockExpiresAt: { $lte: now } },
      ],
    },
    {
      $set: {
        status: 'processing',
        errorMessage: null,
        processingLockId: lockId,
        processingLockExpiresAt: new Date(now.getTime() + LOCK_TTL_MS),
        updatedAt: now,
      },
      $inc: { attemptCount: 1 },
    },
    { returnDocument: 'after' },
  )
}

async function processVideo(siteId: string, videoId: string) {
  const lockId = new ObjectId().toHexString()
  const claimed = await claimVideo(siteId, videoId, lockId)

  if (!claimed) {
    const latest = await videos().findOne({
      _id: ObjectId.createFromHexString(videoId),
      siteId,
    })
    if (!latest) {
      throw new NonRetryableVideoError('Video record not found')
    }
    console.log(
      latest.status === 'ready'
        ? 'Video already ready, skipping'
        : 'Video locked by another worker, skipping',
      siteId,
      videoId,
    )
    return
  }

  if (!claimed.originalKey) {
    await markVideoFailed(videoId, 'Video original key is missing')
    throw new NonRetryableVideoError('Video original key is missing')
  }

  const workDir = workDirFor(videoId)
  const originalPath = path.join(
    workDir,
    `original.${claimed.originalExt || 'mp4'}`,
  )
  const uploadedKeys: string[] = []

  try {
    await fs.emptyDir(workDir)

    const sizeBytes = await downloadOriginal(claimed.originalKey, originalPath)
    const probe = await ffprobeVideo(originalPath)

    if (probe.durationSeconds > MAX_DURATION_SECONDS) {
      throw new NonRetryableVideoError(
        `Video is too long (max ${MAX_DURATION_SECONDS} seconds)`,
      )
    }

    await videos().updateOne(
      { _id: claimed._id },
      {
        $set: {
          durationSeconds: Math.round(probe.durationSeconds * 100) / 100,
          width: probe.width,
          height: probe.height,
          hasAudio: probe.hasAudio,
          originalSize: sizeBytes,
          updatedAt: new Date(),
        },
      },
    )

    const thumbKey = `${siteId}/videos/${videoId}/thumb.jpg`
    const thumbPath = path.join(workDir, 'thumb.jpg')
    await generateThumbnail(originalPath, thumbPath, probe.durationSeconds)
    const thumbBytes = (await fs.stat(thumbPath)).size
    await uploadFile(thumbKey, thumbPath, 'image/jpeg')
    uploadedKeys.push(thumbKey)
    await videos().updateOne(
      { _id: claimed._id },
      {
        $set: {
          thumbnailKey: thumbKey,
          thumbnailSize: thumbBytes,
          updatedAt: new Date(),
        },
      },
    )

    const renditions: Record<
      string,
      { status: string; key: string | null; bytes: number | null }
    > = {}

    let renditionBytesTotal = 0
    for (const tier of RENDITION_TIERS) {
      const stillExists = await videos().findOne(
        { _id: claimed._id },
        { projection: { _id: 1 } },
      )
      if (!stillExists) {
        throw new NonRetryableVideoError('Video was deleted during processing')
      }

      const outKey = `${siteId}/videos/${videoId}/${tier.file}`
      const outPath = path.join(workDir, tier.file)

      await encodeMp4Rendition({
        inputPath: originalPath,
        outputPath: outPath,
        sourceHeight: probe.height,
        targetHeight: tier.height,
        hasAudio: probe.hasAudio,
        forceMute: tier.forceMute,
      })
      const outBytes = (await fs.stat(outPath)).size
      renditionBytesTotal += outBytes
      await uploadFile(outKey, outPath, 'video/mp4')
      uploadedKeys.push(outKey)

      renditions[tier.name] = {
        status: 'ready',
        key: outKey,
        bytes: outBytes,
      }
      await videos().updateOne(
        { _id: claimed._id },
        {
          $set: {
            [`renditions.${tier.name}`]: renditions[tier.name],
            updatedAt: new Date(),
          },
        },
      )
      console.log(`Encoded ${tier.name} for`, siteId, videoId)
    }

    const totalBytes = sizeBytes + thumbBytes + renditionBytesTotal
    const previousBytes =
      typeof claimed.totalBytes === 'number' && Number.isFinite(claimed.totalBytes)
        ? claimed.totalBytes
        : 0
    const delta = totalBytes - previousBytes

    // Only settle once: match processing + previous billed total.
    const updated = await videos().updateOne(
      {
        _id: claimed._id,
        status: 'processing',
        totalBytes: previousBytes,
      },
      {
        $set: {
          status: 'ready',
          renditions,
          totalBytes,
          thumbnailSize: thumbBytes,
          errorMessage: null,
          processingLockId: null,
          processingLockExpiresAt: null,
          completedAt: new Date(),
          updatedAt: new Date(),
        },
      },
    )

    if (updated.matchedCount === 0) return

    try {
      await adjustSiteMediaUsage(siteId, 'videos', { bytes: delta })
    } catch (adjustError) {
      // Revert so a retry can claim/settle again.
      await videos().updateOne(
        { _id: claimed._id, status: 'ready', totalBytes },
        {
          $set: {
            status: 'processing',
            totalBytes: previousBytes,
            processingLockId: lockId,
            processingLockExpiresAt: new Date(Date.now() + LOCK_TTL_MS),
            completedAt: null,
            updatedAt: new Date(),
          },
        },
      )
      throw adjustError
    }

    await purgeVideoCache(uploadedKeys)
    console.log('Optimised video', siteId, videoId)
  } catch (e: any) {
    if (e instanceof NonRetryableVideoError) {
      await markVideoFailed(videoId, e.message)
      throw e
    }
    await videos().updateOne(
      { _id: ObjectId.createFromHexString(videoId), processingLockId: lockId },
      {
        $set: {
          processingLockExpiresAt: new Date(0),
          errorMessage: e?.message || 'Video processing failed',
          updatedAt: new Date(),
        },
      },
    )
    throw e
  } finally {
    await fs.remove(workDir).catch(() => undefined)
  }
}

OptimiseVideoQueue.onItem = async (item) => {
  const { items } = JSON.parse(item.content.payload)
  const errors: Error[] = []

  for (const entry of items as { siteId: string; videoId: string }[]) {
    const { siteId, videoId } = entry
    try {
      await processVideo(siteId, videoId)
    } catch (e: any) {
      if (e instanceof NonRetryableVideoError) {
        console.error('Non-retryable video error', siteId, videoId, e.message)
        continue
      }
      console.error('Transient video processing error', siteId, videoId, e)
      errors.push(e)
      if (!item.canRetry()) {
        await markVideoFailed(
          videoId,
          e?.message || 'Video processing failed after retries',
        )
      }
    }
  }

  if (errors.length > 0) throw errors[0]
}

export default OptimiseVideoQueue

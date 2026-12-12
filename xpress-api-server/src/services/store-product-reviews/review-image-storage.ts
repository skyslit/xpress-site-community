import { randomUUID } from 'crypto'
import sharp from 'sharp'
import { getMediaStorage, type ObjectStore } from '../../lib/storage'
import { assertMediaQuota } from '../site-media-quota'
import { serviceError } from '../store-coupons/schemas'

const REVIEW_IMAGE_MEDIUM_WIDTH = 900
const REVIEW_IMAGE_MIN_WIDTH = 320
const REVIEW_IMAGE_TARGET_BYTES = 300 * 1024

function mediaStorage(): ObjectStore {
  try {
    return getMediaStorage()
  } catch (error) {
    console.error('Review image storage is not configured:', error)
    throw serviceError('Bucket is not configured', 500)
  }
}

export function getReviewImageS3Key(siteId: string, fileId: string): string {
  return `reviews/${siteId}/${fileId}`
}

async function prepareReviewImageInput(input: Buffer): Promise<Buffer> {
  return sharp(input).rotate().toBuffer()
}

async function resizeReviewImageToMedium(input: Buffer) {
  const prepared = await prepareReviewImageInput(input)
  const metadata = await sharp(prepared).metadata()
  const originalWidth = metadata.width ?? 0

  if (!originalWidth) {
    throw serviceError('Invalid image file', 400)
  }

  const startingWidth = Math.min(originalWidth, REVIEW_IMAGE_MEDIUM_WIDTH)
  let currentWidth = startingWidth
  let best = await sharp(prepared)
    .resize({ width: currentWidth, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 85, force: true })
    .toBuffer()

  if (best.length <= REVIEW_IMAGE_TARGET_BYTES) {
    const outMeta = await sharp(best).metadata()
    return {
      buffer: best,
      contentType: 'image/webp',
      width: outMeta.width ?? currentWidth,
      height: outMeta.height ?? 0,
    }
  }

  while (currentWidth > REVIEW_IMAGE_MIN_WIDTH) {
    currentWidth = Math.max(REVIEW_IMAGE_MIN_WIDTH, Math.round(currentWidth * 0.85))
    const attempt = await sharp(prepared)
      .resize({ width: currentWidth, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80, force: true })
      .toBuffer()
    best = attempt
    if (attempt.length <= REVIEW_IMAGE_TARGET_BYTES) break
  }

  const outMeta = await sharp(best).metadata()
  return {
    buffer: best,
    contentType: 'image/webp',
    width: outMeta.width ?? currentWidth,
    height: outMeta.height ?? 0,
  }
}

export async function uploadReviewImageToBucket(siteId: string, input: Buffer) {
  const storage = mediaStorage()
  const fileId = randomUUID().replace(/-/g, '')
  const key = getReviewImageS3Key(siteId, fileId)
  const processed = await resizeReviewImageToMedium(input)

  await assertMediaQuota(siteId, processed.buffer.length)

  await storage.put(key, processed.buffer, {
    contentType: processed.contentType,
    publicRead: true,
  })

  return {
    fileId,
    path: key,
    width: processed.width,
    height: processed.height,
    bytes: processed.buffer.length,
  }
}

export async function deleteReviewImageFromBucket(path: string): Promise<void> {
  if (!path) return
  await mediaStorage().delete(path)
}

export async function deleteReviewImagesFromBucket(paths: string[]): Promise<void> {
  await Promise.all(
    paths.map(async (imagePath) => {
      try {
        await deleteReviewImageFromBucket(imagePath)
      } catch (error) {
        console.error('Failed to delete review image from bucket:', imagePath, error)
      }
    }),
  )
}

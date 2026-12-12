import { z } from 'zod'
import { siteIdQuerySchema, serviceError } from '../store-coupons/schemas'
import { ALLOWED_VIDEO_MIME_TYPES, MAX_VIDEO_BYTES } from './constants'

export { siteIdQuerySchema, serviceError }

export const siteVideosListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})

export const siteVideoIdParamSchema = z.object({
  videoId: z.string().regex(/^[a-fA-F0-9]{24}$/, 'Invalid video id'),
})

export const siteVideoUploadUrlBodySchema = z.object({
  fileName: z.string().min(1).max(512),
  mimeType: z.string().min(1).max(128),
  sizeBytes: z.number().int().positive(),
})

export function parseUploadUrlBody(body: unknown) {
  const parsed = siteVideoUploadUrlBodySchema.safeParse(body)
  if (!parsed.success) {
    throw serviceError(parsed.error.issues[0]?.message ?? 'Invalid request body', 400)
  }
  const { fileName, mimeType, sizeBytes } = parsed.data
  const normalizedMime = mimeType.toLowerCase().split(';')[0].trim()
  if (!ALLOWED_VIDEO_MIME_TYPES.has(normalizedMime)) {
    throw serviceError('Unsupported video MIME type', 400)
  }
  if (sizeBytes > MAX_VIDEO_BYTES) {
    throw serviceError('Video too large (max 100MB)', 400)
  }
  return { fileName, mimeType: normalizedMime, sizeBytes }
}

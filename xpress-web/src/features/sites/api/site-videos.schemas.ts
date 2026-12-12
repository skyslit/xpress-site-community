import { z } from 'zod'
import { paginationSchema } from './collections.schemas'

const dateLike = z
  .union([z.string(), z.date(), z.null()])
  .transform((v) => {
    if (v == null) return null
    return v instanceof Date ? v.toISOString() : String(v)
  })

const renditionSchema = z.object({
  status: z.string(),
  url: z.string().nullable().optional(),
  bytes: z.number().nullable().optional(),
})

export const siteVideoSchema = z.object({
  id: z.string(),
  siteId: z.string(),
  fileName: z.string(),
  status: z.enum(['uploading', 'processing', 'ready', 'failed']),
  mimeType: z.string(),
  originalSize: z.number(),
  totalBytes: z.number(),
  originalExt: z.string().optional(),
  originalUrl: z.string().nullable().optional(),
  durationSeconds: z.number().nullable().optional(),
  width: z.number().nullable().optional(),
  height: z.number().nullable().optional(),
  hasAudio: z.boolean().nullable().optional(),
  renditions: z.record(z.string(), renditionSchema).default({}),
  thumbnailUrl: z.string().nullable().optional(),
  thumbnailSize: z.number().nullable().optional(),
  errorMessage: z.string().nullable().optional(),
  createdAt: dateLike,
  updatedAt: dateLike,
  completedAt: dateLike,
})

export type SiteVideo = z.infer<typeof siteVideoSchema>

export const siteVideoUploadUrlResponseSchema = z.object({
  success: z.boolean(),
  videoId: z.string(),
  uploadUrl: z.string(),
  headers: z.record(z.string(), z.string()),
})

export const siteVideoResponseSchema = z.object({
  success: z.boolean(),
  video: siteVideoSchema,
})

export const siteVideosListResponseSchema = z.object({
  success: z.boolean(),
  videos: z.array(siteVideoSchema),
  count: z.number(),
  pagination: paginationSchema,
})

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024
export const MAX_VIDEO_DURATION_SECONDS = 90

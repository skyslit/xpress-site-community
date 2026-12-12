import { publicAssetUrl } from '../../lib/storage/config'

export const MAX_VIDEO_BYTES = 100 * 1024 * 1024

/**
 * Abandoned upload-url rows without a completed PUT.
 * Presigned URL expires in 15m — 30m leaves a short grace window then frees quota.
 */
export const UPLOADING_STALE_MS = 30 * 60 * 1000

const VIDEO_RENDITION_NAMES = [
  '480p',
  '720p',
  '480p-muted',
  '720p-muted',
] as const

export type VideoRenditionName = (typeof VIDEO_RENDITION_NAMES)[number]

export const VIDEO_STATUS = {
  uploading: 'uploading',
  processing: 'processing',
  ready: 'ready',
  failed: 'failed',
} as const

export const RENDITION_STATUS = {
  pending: 'pending',
  ready: 'ready',
} as const

export type RenditionStatus = (typeof RENDITION_STATUS)[keyof typeof RENDITION_STATUS]

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
])

export function emptyRenditions(): Record<
  VideoRenditionName,
  { status: RenditionStatus; key: string | null; bytes: number | null }
> {
  return {
    '480p': { status: RENDITION_STATUS.pending, key: null, bytes: null },
    '720p': { status: RENDITION_STATUS.pending, key: null, bytes: null },
    '480p-muted': { status: RENDITION_STATUS.pending, key: null, bytes: null },
    '720p-muted': { status: RENDITION_STATUS.pending, key: null, bytes: null },
  }
}

export function extensionFromFileName(fileName: string, mimeType: string): string {
  const fromName = fileName.includes('.')
    ? fileName.split('.').pop()?.toLowerCase()
    : undefined
  if (fromName && /^[a-z0-9]{1,5}$/.test(fromName)) {
    return fromName
  }
  switch (mimeType) {
    case 'video/quicktime':
      return 'mov'
    case 'video/webm':
      return 'webm'
    case 'video/x-m4v':
      return 'm4v'
    default:
      return 'mp4'
  }
}

/** Same public asset host as image assets (cdn.<BASE_DOMAIN>, or the renderer's /cdn in local storage mode). */
export function videoCdnUrl(key: string | null | undefined): string | null {
  if (!key) return null
  return publicAssetUrl(key)
}

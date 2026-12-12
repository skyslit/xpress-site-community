import { getPublicAssetBaseUrl } from '@/lib/get-public-asset-base-url'

/** Deterministic CDN URLs for site videos (matches worker output keys). */
export function siteVideoThumbnailUrl(siteId: string, videoId: string): string {
  return `${getPublicAssetBaseUrl()}/${siteId}/videos/${videoId}/thumb.jpg`
}

/** Admin preview always uses 480p unmuted (deterministic; no device ladder). */
export function siteVideoPreviewUrl(siteId: string, videoId: string): string {
  return `${getPublicAssetBaseUrl()}/${siteId}/videos/${videoId}/480.mp4`
}

/** Shared admin <video> preview attrs. */
export const adminSiteVideoProps = {
  controls: true,
  controlsList: 'nodownload',
  disablePictureInPicture: true,
  playsInline: true,
  preload: 'metadata',
} as const

import type { SiteVideo } from '@/features/sites/api/site-videos.schemas'

export const videoStatusLabel = (status: SiteVideo['status']) => {
  switch (status) {
    case 'uploading':
    case 'processing':
      return 'Processing'
    case 'ready':
      return 'Ready'
    case 'failed':
      return 'Failed'
  }
}

/** Prefer 480p; fall back to original while processing/failed. */
export const videoPreviewSrc = (video: SiteVideo): string | undefined => {
  const ready480 = video.renditions['480p']?.url
  if (ready480) return ready480
  if (
    video.status === 'processing' ||
    video.status === 'uploading' ||
    video.status === 'failed'
  ) {
    return video.originalUrl || undefined
  }
  return undefined
}

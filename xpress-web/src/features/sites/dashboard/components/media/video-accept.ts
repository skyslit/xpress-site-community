/** Must match API `ALLOWED_VIDEO_MIME_TYPES`. */
export const ACCEPTED_VIDEO_MIME = {
  'video/mp4': ['.mp4'],
  'video/quicktime': ['.mov'],
  'video/webm': ['.webm'],
  'video/x-m4v': ['.m4v'],
} as const

const ALLOWED_VIDEO_MIME = new Set(Object.keys(ACCEPTED_VIDEO_MIME))
const VIDEO_EXT_RE = /\.(mp4|mov|webm|m4v)$/i

export const isVideoFile = (file: File) => {
  const mime = (file.type || '').split(';')[0].trim().toLowerCase()
  if (mime && ALLOWED_VIDEO_MIME.has(mime)) return true
  // Some browsers leave type empty; fall back to extension.
  if (!mime) return VIDEO_EXT_RE.test(file.name)
  return false
}

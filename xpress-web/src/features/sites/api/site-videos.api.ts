import { env } from '@/config/env'
import { client } from '@/lib/http/client'
import {
  siteVideoResponseSchema,
  siteVideoUploadUrlResponseSchema,
  siteVideosListResponseSchema,
  type SiteVideo,
} from './site-videos.schemas'

export type ListSiteVideosParams = {
  page?: number
  limit?: number
}

export class UploadAbortedError extends Error {
  constructor() {
    super('Upload aborted')
    this.name = 'UploadAbortedError'
  }
}

export const isUploadAbortedError = (error: unknown) =>
  error instanceof UploadAbortedError ||
  (typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === 'ERR_CANCELED')

export const listSiteVideos = async (
  siteId: string,
  params: ListSiteVideosParams = {},
) => {
  const { data } = await client.get('/sites/v1/videos', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? 50,
    },
  })
  return siteVideosListResponseSchema.parse(data)
}

export const deleteSiteVideo = async (siteId: string, videoId: string) => {
  await client.delete(`/sites/v1/videos/${videoId}`, {
    params: { siteId },
  })
}

/** Re-enqueue processing for a failed (or stuck uploading) video that already has bytes in R2. */
export const retrySiteVideoProcessing = async (
  siteId: string,
  videoId: string,
): Promise<SiteVideo> => {
  const { data } = await client.post(
    `/sites/v1/videos/${videoId}/complete`,
    {},
    { params: { siteId } },
  )
  return siteVideoResponseSchema.parse(data).video
}

const putVideoToPresignedUrl = (
  uploadUrl: string,
  file: File,
  headers: Record<string, string>,
  onProgress?: (percent: number) => void,
  signal?: AbortSignal,
): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new UploadAbortedError())
      return
    }

    const xhr = new XMLHttpRequest()
    xhr.open('PUT', uploadUrl)
    for (const [key, value] of Object.entries(headers)) {
      xhr.setRequestHeader(key, value)
    }

    const onAbort = () => {
      xhr.abort()
    }
    signal?.addEventListener('abort', onAbort)

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }

    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !onProgress) return
      onProgress(Math.round((event.loaded / event.total) * 100))
    }
    xhr.onload = () => {
      cleanup()
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
        return
      }
      reject(new Error(`Upload failed (${xhr.status})`))
    }
    xhr.onerror = () => {
      cleanup()
      reject(
        new Error(
          'Upload failed (network error). If this persists, check R2 bucket CORS for your web origin.',
        ),
      )
    }
    xhr.onabort = () => {
      cleanup()
      reject(new UploadAbortedError())
    }
    xhr.send(file)
  })

export const readVideoDurationSeconds = (file: File): Promise<number> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      const duration = video.duration
      URL.revokeObjectURL(url)
      if (!Number.isFinite(duration) || duration <= 0) {
        reject(new Error('Could not read video duration'))
        return
      }
      resolve(duration)
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read video metadata'))
    }
    video.src = url
  })

export type UploadSiteVideoOptions = {
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}

export const uploadSiteVideo = async (
  siteId: string,
  file: File,
  options: UploadSiteVideoOptions = {},
): Promise<SiteVideo> => {
  const { onProgress, signal } = options
  if (signal?.aborted) throw new UploadAbortedError()

  const { data: uploadData } = await client.post(
    '/sites/v1/videos/upload-url',
    {
      fileName: file.name,
      mimeType: file.type || 'video/mp4',
      sizeBytes: file.size,
    },
    { params: { siteId }, signal },
  )
  const { videoId, uploadUrl, headers } =
    siteVideoUploadUrlResponseSchema.parse(uploadData)

  let putSucceeded = false
  try {
    if (signal?.aborted) throw new UploadAbortedError()
    // S3 returns an absolute presigned URL; self-hosted local storage returns a
    // path on the API server, resolved here against the API origin.
    const resolvedUploadUrl = new URL(uploadUrl, `${env.VITE_API_BASE_URL}/`).toString()
    await putVideoToPresignedUrl(resolvedUploadUrl, file, headers, onProgress, signal)
    putSucceeded = true

    if (signal?.aborted) throw new UploadAbortedError()
    const { data: completeData } = await client.post(
      `/sites/v1/videos/${videoId}/complete`,
      {},
      { params: { siteId }, signal },
    )
    return siteVideoResponseSchema.parse(completeData).video
  } catch (error) {
    // Drop orphan DB/R2 rows when the user cancels or the PUT never finished.
    // If PUT succeeded but complete failed, keep the row so Retry can re-enqueue.
    if (!putSucceeded || isUploadAbortedError(error)) {
      try {
        await deleteSiteVideo(siteId, videoId)
      } catch {
        // Best-effort cleanup; abandoned rows are still removable from the library.
      }
    }
    throw error
  }
}

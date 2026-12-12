import { useRef, useState } from 'react'
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import {
  deleteSiteVideo,
  isUploadAbortedError,
  listSiteVideos,
  readVideoDurationSeconds,
  retrySiteVideoProcessing,
  UploadAbortedError,
  uploadSiteVideo,
} from '@/features/sites/api/site-videos.api'
import {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SECONDS,
} from '@/features/sites/api/site-videos.schemas'

const PAGE_SIZE = 50

export const useSiteVideosLibrary = (siteId: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: queryKeys.siteVideos.list(siteId),
    enabled: Boolean(siteId) && enabled,
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      listSiteVideos(siteId, { page: pageParam, limit: PAGE_SIZE }),
    getNextPageParam: (last) =>
      last.pagination.hasNextPage ? last.pagination.currentPage + 1 : undefined,
    refetchInterval: (query) => {
      const videos =
        query.state.data?.pages.flatMap((page) => page.videos) ?? []
      const pending = videos.some(
        (v) => v.status === 'processing' || v.status === 'uploading',
      )
      return pending ? 2500 : false
    },
  })

export type UploadVideoState = {
  phase: 'idle' | 'checking' | 'uploading' | 'completing' | 'error'
  progress: number
  error: string | null
}

const idleState = (): UploadVideoState => ({
  phase: 'idle',
  progress: 0,
  error: null,
})

export const useUploadSiteVideo = (siteId: string) => {
  const queryClient = useQueryClient()
  const [state, setState] = useState<UploadVideoState>(idleState)
  const abortRef = useRef<AbortController | null>(null)

  const abort = () => {
    abortRef.current?.abort()
    abortRef.current = null
  }

  const mutation = useMutation({
    mutationFn: async (file: File) => {
      abort()
      const controller = new AbortController()
      abortRef.current = controller

      setState({ phase: 'checking', progress: 0, error: null })

      if (file.size > MAX_VIDEO_BYTES) {
        throw new Error('Video too large (max 100MB)')
      }

      const duration = await readVideoDurationSeconds(file)
      if (controller.signal.aborted) throw new UploadAbortedError()
      if (duration > MAX_VIDEO_DURATION_SECONDS) {
        throw new Error('Video is too long (max 90 seconds)')
      }

      setState({ phase: 'uploading', progress: 0, error: null })

      try {
        return await uploadSiteVideo(siteId, file, {
          signal: controller.signal,
          onProgress: (percent) => {
            setState({
              phase: percent >= 100 ? 'completing' : 'uploading',
              progress: percent,
              error: null,
            })
          },
        })
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
      }
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteVideos.all(siteId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteMediaUsage.all(siteId),
      })
    },
    onError: (error) => {
      if (isUploadAbortedError(error)) {
        setState(idleState())
        return
      }
      setState({
        phase: 'error',
        progress: 0,
        error: error instanceof Error ? error.message : 'Upload failed',
      })
    },
  })

  const reset = () => {
    abort()
    setState(idleState())
    mutation.reset()
  }

  return {
    ...mutation,
    uploadState: state,
    abort,
    reset,
  }
}

export const useDeleteSiteVideo = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (videoId: string) => deleteSiteVideo(siteId, videoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteVideos.all(siteId),
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteMediaUsage.all(siteId),
      })
    },
  })
}

export const useRetrySiteVideo = (siteId: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (videoId: string) => retrySiteVideoProcessing(siteId, videoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.siteVideos.all(siteId),
      })
    },
  })
}

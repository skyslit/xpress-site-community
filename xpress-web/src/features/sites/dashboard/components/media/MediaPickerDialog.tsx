import { useCallback, useEffect, useRef, useState } from 'react'
import {
  FolderOpenIcon,
  ImageIcon,
  ImagesIcon,
  Loader2Icon,
  UploadIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { useDebouncedValue } from '../../hooks/useDebouncedValue'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { apiErrorMessage } from '@/lib/http/errors'
import {
  fetchSiteFileBlob,
  fetchSiteFileForCrop,
  formatBytesShort,
  type SiteMediaUsage,
} from '@/features/sites/api/site-files.api'
import { isUploadAbortedError } from '@/features/sites/api/site-videos.api'
import { cn } from '@/lib/utils'
import {
  useSiteFilesLibrary,
  useSiteMediaUsage,
  useStockPhotos,
  useUploadSiteFile,
} from '../../hooks/useSiteFiles'
import { useSiteVideosLibrary, useUploadSiteVideo } from '../../hooks/useSiteVideos'
import { ProductSearchInput } from '../store/ProductSearchInput'
import {
  ImageDeviceUploadBanner,
  type ImageDeviceUploadMode,
} from './ImageDeviceUploadBanner'
import { MediaCropStep, type MediaPickerResult } from './MediaCropStep'

export type { MediaPickerResult }
import { MediaDropzone } from './MediaDropzone'
import { MediaLibraryBurst } from './MediaLibraryBurst'
import {
  canUploadSiteVideo,
  getVideoUploadPlanMessage,
  isMediaQuotaError,
  isMediaQuotaExceeded,
  isNearMediaQuota,
} from './media-quota'
import { useSiteDashboardContext } from '../../hooks/useSiteDashboardContext'
import { StorageFullModal } from './StorageFullModal'
import { isVideoFile } from './video-accept'

type MediaPickerDialogProps = {
  open: boolean
  siteId: string
  cropType: string
  imageDeviceMode?: ImageDeviceUploadMode
  /** When true, allow site video upload + video tiles in the library. Default false. */
  allowVideo?: boolean
  onComplete: (result: MediaPickerResult) => void
  /** Called when a library video is selected. Only used when `allowVideo` is true. */
  onVideoSelected?: (videoId: string) => void
  onCancel: () => void
}

/** HEIC/HEIF can't be decoded by most browsers; the server converts it to WebP. */
const isBrowserDecodable = (file: File) =>
  !/hei[cf]/i.test(file.type) && !/\.hei[cf]$/i.test(file.name)

type PickerTab = 'upload' | 'library' | 'stock'
type BusyKind = 'upload' | 'load' | null

const thumbButtonClass =
  'overflow-hidden rounded-lg border border-border bg-muted/30 transition-[opacity,box-shadow] duration-150 hover:opacity-90 hover:shadow-sm active:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50'

const tabTriggerClass =
  'gap-1.5 rounded-none border-0 bg-transparent text-xs shadow-none after:!bottom-0 data-active:border-transparent data-active:bg-transparent data-active:shadow-none sm:text-sm'

const MediaStorageUsageLabel = ({
  usage,
  onOpenStorageOptions,
}: {
  usage: SiteMediaUsage
  onOpenStorageOptions: () => void
}) => {
  const isOver = isMediaQuotaExceeded(usage)
  const isNear = isNearMediaQuota(usage)
  const label = `${formatBytesShort(usage.usedBytes)} / ${formatBytesShort(usage.limitBytes)}`
  const toneClass = isOver
    ? 'text-destructive'
    : isNear
      ? 'text-warning'
      : 'text-muted-foreground'

  const body = (
    <>
      <p className={cn('pt-0.5 text-xs tabular-nums', toneClass)}>{label}</p>
      {isOver ? (
        <p className="mt-0.5 max-w-[11rem] text-[10px] leading-snug text-destructive sm:text-[11px]">
          Storage full — tap for options
        </p>
      ) : null}
      {isNear ? (
        <p className="mt-0.5 max-w-[11rem] text-[10px] leading-snug text-warning sm:text-[11px]">
          Almost full — tap for options
        </p>
      ) : null}
    </>
  )

  if (isOver || isNear) {
    return (
      <Button
        type="button"
        variant="ghost"
        className="h-auto shrink-0 flex-col items-end gap-0 rounded-md px-0 py-0 text-right font-normal whitespace-normal hover:bg-transparent hover:opacity-80"
        onClick={onOpenStorageOptions}
      >
        {body}
      </Button>
    )
  }

  return <div className="shrink-0 text-right">{body}</div>
}

export const MediaPickerDialog = ({
  open,
  siteId,
  cropType,
  imageDeviceMode,
  allowVideo = false,
  onComplete,
  onVideoSelected,
  onCancel,
}: MediaPickerDialogProps) => {
  const { siteCountry } = useSiteDashboardContext()
  const videoUploadPlanMessage = getVideoUploadPlanMessage(siteCountry.countryCode)
  const uploadFile = useUploadSiteFile(siteId)
  const {
    mutateAsync: uploadVideo,
    isPending: isVideoUploading,
    uploadState,
    reset: resetVideoUpload,
    abort: abortVideoUpload,
  } = useUploadSiteVideo(siteId)

  const [tab, setTab] = useState<PickerTab>('upload')
  const [cropTarget, setCropTarget] = useState<{
    imageId: string
    originalImageId: string
    imageSrc: string
    cropImageSrc: string
  } | null>(null)
  const [busy, setBusy] = useState<BusyKind>(null)
  const [stockQuery, setStockQuery] = useState('')
  const [storageFullOpen, setStorageFullOpen] = useState(false)
  const openRef = useRef(open)
  openRef.current = open
  const libraryScrollRestoreRef = useRef<number | null>(null)
  const debouncedStockQuery = useDebouncedValue(
    open && tab === 'stock' ? stockQuery.trim() || 'nature' : '',
    300,
  )

  const savedQuery = useSiteFilesLibrary(siteId, open && tab === 'library')
  const videosQuery = useSiteVideosLibrary(
    siteId,
    allowVideo && open && tab === 'library',
  )
  const mediaUsageQuery = useSiteMediaUsage(siteId, open)
  const stockPhotosQuery = useStockPhotos(
    siteId,
    debouncedStockQuery,
    debouncedStockQuery.length > 0,
  )

  const mediaUsage = mediaUsageQuery.data ?? null
  const savedFiles = savedQuery.data?.pages.flatMap((page) => page.files) ?? []
  const savedVideos = allowVideo
    ? (videosQuery.data?.pages.flatMap((page) => page.videos) ?? [])
    : []
  const stockPhotos = stockPhotosQuery.data?.photos ?? []
  const isBusy = busy !== null || (allowVideo && isVideoUploading)
  const storageFull = isMediaQuotaExceeded(mediaUsage)
  const libraryHasNextPage = Boolean(
    savedQuery.hasNextPage || (allowVideo && videosQuery.hasNextPage),
  )
  const libraryFetchingNextPage =
    savedQuery.isFetchingNextPage ||
    (allowVideo && videosQuery.isFetchingNextPage)
  const libraryEmpty =
    savedFiles.length === 0 &&
    savedVideos.length === 0 &&
    !savedQuery.isPending &&
    !(allowVideo && videosQuery.isPending)

  const clearCropTarget = () => {
    setCropTarget((prev) => {
      if (!prev) return null
      URL.revokeObjectURL(prev.imageSrc)
      if (prev.cropImageSrc !== prev.imageSrc) {
        URL.revokeObjectURL(prev.cropImageSrc)
      }
      return null
    })
  }

  useEffect(() => {
    if (open) return
    resetVideoUpload()
    setTab('upload')
    clearCropTarget()
    setBusy(null)
    setStockQuery('')
    setStorageFullOpen(false)
    libraryScrollRestoreRef.current = null
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on close only
  }, [open])

  const openStorageFullModal = useCallback(() => {
    setStorageFullOpen(true)
    void mediaUsageQuery.refetch()
  }, [mediaUsageQuery])

  const goToLibraryToDelete = useCallback(() => {
    setStorageFullOpen(false)
    clearCropTarget()
    setTab('library')
  }, [])

  const handleQuotaAwareError = useCallback(
    (error: unknown, fallback: string) => {
      if (isMediaQuotaError(error)) {
        openStorageFullModal()
        return
      }
      toast.error(apiErrorMessage(error, fallback))
    },
    [openStorageFullModal],
  )

  const openCrop = (imageId: string, blob: Blob) => {
    if (!openRef.current) return
    const imageSrc = URL.createObjectURL(blob)
    setCropTarget({
      imageId,
      originalImageId: imageId,
      imageSrc,
      cropImageSrc: imageSrc,
    })
  }

  const openCropFromLibrary = async (fileId: string, scrollTop: number) => {
    setBusy('load')
    try {
      const { blob, sourceFileId } = await fetchSiteFileForCrop(siteId, fileId)
      if (!openRef.current) return

      const selectedBlob =
        sourceFileId === fileId ? blob : await fetchSiteFileBlob(siteId, fileId)
      if (!openRef.current) return

      const imageSrc = URL.createObjectURL(selectedBlob)
      libraryScrollRestoreRef.current = scrollTop
      setCropTarget({
        imageId: fileId,
        originalImageId: sourceFileId,
        imageSrc,
        cropImageSrc:
          sourceFileId === fileId ? imageSrc : URL.createObjectURL(blob),
      })
    } catch {
      libraryScrollRestoreRef.current = null
      toast.error('Failed to load image for cropping')
    } finally {
      setBusy(null)
    }
  }

  const uploadThenCrop = async (file: File) => {
    setBusy('upload')
    try {
      const result = await uploadFile.mutateAsync({ file })
      openCrop(
        result.fileId,
        isBrowserDecodable(file)
          ? file
          : await fetchSiteFileBlob(siteId, result.fileId),
      )
    } catch (error) {
      handleQuotaAwareError(error, 'Failed to upload image')
    } finally {
      setBusy(null)
    }
  }

  const uploadVideoToLibrary = async (file: File) => {
    let usage = mediaUsageQuery.data
    if (!usage) {
      const result = await mediaUsageQuery.refetch()
      usage = result.data
    }
    if (usage && !canUploadSiteVideo(usage.plan)) {
      toast.error(videoUploadPlanMessage)
      return
    }
    try {
      const video = await uploadVideo(file)
      if (!openRef.current) return
      toast.message(
        video.status === 'ready'
          ? 'Video uploaded'
          : 'Upload complete — processing video',
      )
      setTab('library')
    } catch (error) {
      if (isUploadAbortedError(error)) return
      if (isMediaQuotaError(error)) resetVideoUpload()
      handleQuotaAwareError(error, 'Video upload failed')
    }
  }

  const handleDroppedFile = (file: File) => {
    if (allowVideo && isVideoFile(file)) {
      void uploadVideoToLibrary(file)
      return
    }
    void uploadThenCrop(file)
  }

  const handleStockSelect = async (imageUrl: string, fileName: string) => {
    if (storageFull) {
      openStorageFullModal()
      return
    }
    setBusy('upload')
    try {
      const response = await fetch(imageUrl)
      if (!response.ok) throw new Error('Failed to download image')
      const blob = await response.blob()
      const file = new File([blob], fileName, {
        type: blob.type || 'image/jpeg',
      })
      const result = await uploadFile.mutateAsync({ file })
      openCrop(result.fileId, blob)
    } catch (error) {
      handleQuotaAwareError(error, 'Failed to upload stock image')
    } finally {
      setBusy(null)
    }
  }

  const storageUsageNode = mediaUsage ? (
    <MediaStorageUsageLabel
      usage={mediaUsage}
      onOpenStorageOptions={openStorageFullModal}
    />
  ) : null

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel()
      }}
    >
      <DialogContent className="flex h-[min(90dvh,760px)] w-[calc(100%-1.5rem)] max-w-xl flex-col gap-0 overflow-hidden p-0 data-open:zoom-in-100 data-closed:zoom-out-100 sm:h-[min(85dvh,680px)] sm:w-full sm:max-w-3xl">
        {cropTarget ? (
          <MediaCropStep
            key={cropTarget.imageId}
            siteId={siteId}
            imageId={cropTarget.imageId}
            originalImageId={cropTarget.originalImageId}
            imageSrc={cropTarget.imageSrc}
            cropImageSrc={cropTarget.cropImageSrc}
            cropType={cropType}
            imageDeviceMode={imageDeviceMode}
            onComplete={onComplete}
            onBack={clearCropTarget}
            onQuotaExceeded={openStorageFullModal}
          />
        ) : (
          <>
            <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-3.5 pr-12 text-left sm:py-4">
              <DialogTitle className="text-base sm:text-lg">
                {allowVideo ? 'Choose media' : 'Choose image'}
              </DialogTitle>
              <DialogDescription className="text-pretty text-xs sm:text-sm">
                {allowVideo
                  ? 'Upload photos or videos, pick from your library, or search stock images.'
                  : 'Upload from your device, pick a saved photo, or search stock images.'}
              </DialogDescription>
            </DialogHeader>

            {imageDeviceMode ? (
              <div className="flex shrink-0 justify-center border-b border-border px-4 py-2.5">
                <ImageDeviceUploadBanner mode={imageDeviceMode} />
              </div>
            ) : null}

            <Tabs
              value={tab}
              onValueChange={(value) => setTab(value as PickerTab)}
              className="flex min-h-0 flex-1 flex-col gap-0"
            >
              <div className="shrink-0 px-4 pt-1">
                <TabsList
                  variant="line"
                  className="h-9 w-full justify-start gap-4 rounded-none border-b border-border bg-transparent p-0"
                >
                  <TabsTrigger
                    value="upload"
                    disabled={isBusy}
                    className={tabTriggerClass}
                  >
                    <UploadIcon aria-hidden="true" />
                    Upload
                  </TabsTrigger>
                  <TabsTrigger
                    value="library"
                    disabled={isBusy}
                    className={tabTriggerClass}
                  >
                    <FolderOpenIcon aria-hidden="true" />
                    Library
                  </TabsTrigger>
                  <TabsTrigger
                    value="stock"
                    disabled={isBusy}
                    className={tabTriggerClass}
                  >
                    <ImagesIcon aria-hidden="true" />
                    Stock
                  </TabsTrigger>
                </TabsList>
              </div>

              <div className="relative flex min-h-0 flex-1 flex-col">
                <TabsContent
                  value="upload"
                  className="m-0 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-3 py-3 outline-none data-[state=inactive]:hidden sm:px-4 sm:py-4"
                >
                  {tab === 'upload' ? (
                    <div className="flex min-h-0 flex-1 flex-col gap-4">
                      {uploadState.phase === 'error' && uploadState.error ? (
                        <Card className="m-auto w-full max-w-sm ring-destructive/30">
                          <CardHeader>
                            <CardTitle>Upload failed</CardTitle>
                            <CardDescription className="text-destructive">
                              {uploadState.error}
                            </CardDescription>
                          </CardHeader>
                          <CardFooter className="justify-end border-0 bg-transparent">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={resetVideoUpload}
                            >
                              Try again
                            </Button>
                          </CardFooter>
                        </Card>
                      ) : allowVideo && isVideoUploading ? (
                        <div
                          className="m-auto flex w-full max-w-sm flex-col gap-4"
                          aria-live="polite"
                          aria-busy="true"
                        >
                          <div className="flex items-center gap-3">
                            <Loader2Icon className="size-5 shrink-0 animate-spin text-muted-foreground" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground">
                                {uploadState.phase === 'checking'
                                  ? 'Checking video'
                                  : uploadState.phase === 'completing'
                                    ? 'Finalising upload'
                                    : 'Uploading video'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Keep this window open until it finishes.
                              </p>
                            </div>
                          </div>
                          <Progress
                            value={Math.max(
                              uploadState.progress,
                              uploadState.phase === 'checking' ? 8 : 0,
                            )}
                            className="h-2 w-full"
                          />
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-sm tabular-nums text-muted-foreground">
                              {uploadState.progress}%
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => abortVideoUpload()}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <MediaDropzone
                          disabled={isBusy}
                          allowVideo={allowVideo}
                          onFile={handleDroppedFile}
                        />
                      )}
                    </div>
                  ) : null}
                </TabsContent>

                <TabsContent
                  value="library"
                  className="m-0 flex min-h-0 flex-1 flex-col overflow-hidden outline-none data-[state=inactive]:hidden"
                >
                  {savedQuery.isPending ||
                  (allowVideo && videosQuery.isPending) ? (
                    <div className="flex h-full min-h-48 flex-1 items-center justify-center px-3 sm:px-4">
                      <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : tab === 'library' ? (
                    libraryEmpty ? (
                      <div className="flex min-h-0 flex-1 flex-col">
                        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-3 py-2.5 sm:px-4">
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-foreground">
                              Your library
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground sm:text-xs">
                              {allowVideo
                                ? 'Photos and videos · Tap a stack to browse crops'
                                : 'Photos · Tap a stack to browse crops'}
                            </p>
                          </div>
                          {storageUsageNode}
                        </div>
                        <div className="flex h-full min-h-48 flex-1 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground sm:text-sm">
                          <ImageIcon className="size-8 opacity-50" />
                          <p>No saved media yet</p>
                          <p className="text-[11px] sm:text-xs">
                            {allowVideo
                              ? 'Upload a photo or video to get started'
                              : 'Upload a photo to get started'}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <MediaLibraryBurst
                        siteId={siteId}
                        files={savedFiles}
                        videos={savedVideos}
                        allowVideo={allowVideo}
                        isBusy={isBusy}
                        hasNextPage={libraryHasNextPage}
                        isFetchingNextPage={libraryFetchingNextPage}
                        scrollRestoreRef={libraryScrollRestoreRef}
                        storageUsage={storageUsageNode}
                        onLoadMore={() => {
                          if (savedQuery.hasNextPage) {
                            void savedQuery.fetchNextPage()
                          }
                          if (allowVideo && videosQuery.hasNextPage) {
                            void videosQuery.fetchNextPage()
                          }
                        }}
                        onSelectFile={(fileId, scrollTop) =>
                          void openCropFromLibrary(fileId, scrollTop)
                        }
                        onSelectVideo={
                          allowVideo && onVideoSelected
                            ? onVideoSelected
                            : undefined
                        }
                      />
                    )
                  ) : null}
                </TabsContent>

                <TabsContent
                  value="stock"
                  className="m-0 flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain outline-none data-[state=inactive]:hidden"
                >
                  {tab === 'stock' ? (
                    <>
                      <div className="shrink-0 border-b border-border px-3 py-3 sm:px-4">
                        <ProductSearchInput
                          value={stockQuery}
                          onChange={setStockQuery}
                          placeholder="Search stock photos"
                          aria-label="Search stock photos"
                        />
                      </div>
                      <div className="flex-1 px-3 py-3 sm:px-4 sm:py-4">
                        {stockPhotosQuery.isPending ? (
                          <div className="flex min-h-48 items-center justify-center">
                            <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
                          </div>
                        ) : stockPhotosQuery.isError ? (
                          <div className="flex min-h-48 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground sm:text-sm">
                            <ImageIcon className="size-8 opacity-50" />
                            Failed to search stock photos
                          </div>
                        ) : stockPhotos.length === 0 ? (
                          <div className="flex min-h-48 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-muted-foreground sm:text-sm">
                            <ImageIcon className="size-8 opacity-50" />
                            No stock photos found
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3">
                            {stockPhotos.map((photo) => (
                              <button
                                key={photo.id}
                                type="button"
                                disabled={isBusy}
                                className={thumbButtonClass}
                                onClick={() =>
                                  void handleStockSelect(
                                    photo.src.large,
                                    `pexels-${photo.id}.jpg`,
                                  )
                                }
                              >
                                <img
                                  src={photo.src.medium}
                                  alt={photo.alt || ''}
                                  className="aspect-square w-full object-cover"
                                  loading="lazy"
                                />
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </>
                  ) : null}
                </TabsContent>

                {busy !== null ? (
                  <div
                    className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/90 px-4 text-center text-xs text-muted-foreground sm:text-sm"
                    aria-live="polite"
                    aria-busy="true"
                  >
                    <Loader2Icon className="size-6 animate-spin" />
                    {busy === 'load' ? 'Loading…' : 'Uploading…'}
                  </div>
                ) : null}
              </div>
            </Tabs>
          </>
        )}
      </DialogContent>
    </Dialog>

    <StorageFullModal
      open={storageFullOpen}
      usage={mediaUsage}
      onClose={() => setStorageFullOpen(false)}
      onFreeSpace={goToLibraryToDelete}
    />
    </>
  )
}

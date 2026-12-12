import { useEffect, useState } from 'react'
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CirclePlayIcon,
  CropIcon,
  ImageIcon,
  PlayIcon,
  PlusIcon,
  VideoIcon,
  XIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { ProductMediaItem } from '@/features/sites/api/products.schemas'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import type { ImageFitMode } from '@/features/sites/lib/new-product-form'
import {
  adminSiteVideoProps,
  siteVideoPreviewUrl,
  siteVideoThumbnailUrl,
} from '@/features/sites/lib/site-video-cdn'
import {
  parseYoutubeId,
  youtubeEmbedUrl,
  youtubeThumbnailUrl,
} from '@/features/sites/lib/youtube-id'
import { MediaCropDialog } from '../../media/MediaCropStep'
import {
  MediaPickerDialog,
  type MediaPickerResult,
} from '../../media/MediaPickerDialog'

type ProductImagesFieldProps = {
  siteId: string
  media: ProductMediaItem[]
  onChange: (media: ProductMediaItem[]) => void
}

const FIT_MODES: ImageFitMode[] = ['cover', 'fit']

function mediaKey(item: ProductMediaItem, index: number): string {
  if (item.kind === 'image') return `image-${item.imageId}-${index}`
  if (item.kind === 'youtube') return `youtube-${item.youtubeId}-${index}`
  return `video-${item.videoId}-${index}`
}

function thumbSrc(siteId: string, item: ProductMediaItem): string {
  if (item.kind === 'youtube') return youtubeThumbnailUrl(item.youtubeId)
  if (item.kind === 'video') return siteVideoThumbnailUrl(siteId, item.videoId)
  return getSiteAssetUrl(siteId, item.imageId)
}

export const ProductImagesField = ({
  siteId,
  media,
  onChange,
}: ProductImagesFieldProps) => {
  const [galleryOpen, setGalleryOpen] = useState(false)
  const [youtubeOpen, setYoutubeOpen] = useState(false)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [youtubeError, setYoutubeError] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [cropImageId, setCropImageId] = useState<string | null>(null)

  useEffect(() => {
    if (activeIndex > media.length - 1) {
      setActiveIndex(Math.max(0, media.length - 1))
    }
  }, [media.length, activeIndex])

  const handleAddImage = (result: MediaPickerResult) => {
    setGalleryOpen(false)
    const imageId = result.croppedImageId
    const existingIndex = media.findIndex(
      (item) => item.kind === 'image' && item.imageId === imageId,
    )
    if (existingIndex !== -1) {
      setActiveIndex(existingIndex)
      return
    }
    const next = [
      ...media,
      { kind: 'image' as const, imageId, fitMode: 'cover' as const },
    ]
    onChange(next)
    setActiveIndex(next.length - 1)
  }

  const handleAddVideo = (videoId: string) => {
    setGalleryOpen(false)
    const existingIndex = media.findIndex(
      (item) => item.kind === 'video' && item.videoId === videoId,
    )
    if (existingIndex !== -1) {
      setActiveIndex(existingIndex)
      return
    }
    const next = [...media, { kind: 'video' as const, videoId, fitMode: 'cover' as const }]
    onChange(next)
    setActiveIndex(next.length - 1)
  }

  const handleAddYoutube = () => {
    const youtubeId = parseYoutubeId(youtubeUrl)
    if (!youtubeId) {
      setYoutubeError('Enter a valid YouTube link')
      return
    }
    const existingIndex = media.findIndex(
      (item) => item.kind === 'youtube' && item.youtubeId === youtubeId,
    )
    if (existingIndex !== -1) {
      setActiveIndex(existingIndex)
      setYoutubeOpen(false)
      setYoutubeUrl('')
      setYoutubeError(null)
      return
    }
    const next = [...media, { kind: 'youtube' as const, youtubeId }]
    onChange(next)
    setActiveIndex(next.length - 1)
    setYoutubeOpen(false)
    setYoutubeUrl('')
    setYoutubeError(null)
  }

  const handleCropComplete = (result: MediaPickerResult) => {
    if (!cropImageId) return
    const croppedImageId = result.croppedImageId
    const next = media.map((item) => {
      if (item.kind !== 'image' || item.imageId !== cropImageId) return item
      const fitMode: ImageFitMode = item.fitMode === 'fit' ? 'fit' : 'cover'
      return {
        kind: 'image' as const,
        imageId: croppedImageId,
        fitMode,
      }
    })
    onChange(next)
  }

  const removeAt = (index: number) => {
    onChange(media.filter((_, i) => i !== index))
  }

  const move = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction
    if (nextIndex < 0 || nextIndex >= media.length) return
    const copy = [...media]
    ;[copy[index], copy[nextIndex]] = [copy[nextIndex], copy[index]]
    onChange(copy)
    if (activeIndex === index) setActiveIndex(nextIndex)
    else if (activeIndex === nextIndex) setActiveIndex(index)
  }

  const setFitMode = (fitMode: ImageFitMode) => {
    const active = media[activeIndex]
    if (!active || active.kind === 'youtube') return
    onChange(
      media.map((item, index) =>
        index === activeIndex && item.kind !== 'youtube'
          ? { ...item, fitMode }
          : item,
      ),
    )
  }

  const activeItem = media[activeIndex]
  const activeIsVideo = activeItem?.kind === 'video'
  const activeIsYoutube = activeItem?.kind === 'youtube'
  const activeImageId =
    activeItem?.kind === 'image' ? activeItem.imageId : null
  const activeVideoId = activeIsVideo ? activeItem.videoId : null
  const activePoster = activeVideoId
    ? siteVideoThumbnailUrl(siteId, activeVideoId)
    : ''
  const activeVideoSrc = activeVideoId
    ? siteVideoPreviewUrl(siteId, activeVideoId)
    : ''
  const activeImageSrc = activeImageId
    ? getSiteAssetUrl(siteId, activeImageId)
    : ''
  const activeFitMode =
    activeItem && activeItem.kind !== 'youtube' && activeItem.fitMode === 'fit'
      ? 'fit'
      : 'cover'

  return (
    <>
      <div className="space-y-3 p-4">
        {media.length === 0 ? (
          <div className="overflow-hidden rounded-xl border border-dashed border-border bg-muted/30">
            <button
              type="button"
              onClick={() => setGalleryOpen(true)}
              className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 px-4 py-10 text-center transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-action/10 text-action">
                <ImageIcon className="size-5" aria-hidden="true" />
              </span>
              <span className="text-sm font-medium text-foreground">
                Add photos or videos
              </span>
              <span className="text-xs text-muted-foreground">
                Saved media, stock, or upload from device
              </span>
            </button>
            <div className="border-t border-dashed border-border px-3 py-2.5">
              <button
                type="button"
                onClick={() => {
                  setYoutubeError(null)
                  setYoutubeOpen(true)
                }}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CirclePlayIcon className="size-4 text-[#FF0000]" aria-hidden="true" />
                Paste a YouTube link
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="group relative aspect-square overflow-hidden rounded-xl border border-border bg-muted/30">
              {activeItem?.kind === 'youtube' ? (
                <iframe
                  key={activeItem.youtubeId}
                  src={youtubeEmbedUrl(activeItem.youtubeId)}
                  title="YouTube video"
                  className="size-full border-0 bg-black"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : activeIsVideo && activeVideoSrc ? (
                <video
                  key={activeVideoId}
                  src={activeVideoSrc}
                  poster={activePoster || undefined}
                  {...adminSiteVideoProps}
                  className={cn(
                    'size-full bg-black',
                    activeFitMode === 'cover' ? 'object-cover' : 'object-contain',
                  )}
                />
              ) : activeImageSrc ? (
                <img
                  src={activeImageSrc}
                  alt=""
                  className={cn(
                    'size-full',
                    activeFitMode === 'cover'
                      ? 'object-cover'
                      : 'object-contain bg-muted/50',
                  )}
                />
              ) : (
                <div className="flex size-full items-center justify-center text-muted-foreground">
                  {activeIsVideo || activeIsYoutube ? (
                    <VideoIcon className="size-10" aria-hidden="true" />
                  ) : (
                    <ImageIcon className="size-10" aria-hidden="true" />
                  )}
                </div>
              )}

              {media.length > 1 ? (
                <div className="pointer-events-none absolute inset-y-0 inset-x-0 flex items-center justify-between px-2 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="pointer-events-auto size-8 rounded-full"
                    disabled={activeIndex === 0}
                    onClick={() => setActiveIndex(activeIndex - 1)}
                    aria-label="Previous media"
                  >
                    <ChevronLeftIcon className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon-sm"
                    className="pointer-events-auto size-8 rounded-full"
                    disabled={activeIndex === media.length - 1}
                    onClick={() => setActiveIndex(activeIndex + 1)}
                    aria-label="Next media"
                  >
                    <ChevronRightIcon className="size-4" />
                  </Button>
                </div>
              ) : null}

              <Button
                type="button"
                variant="secondary"
                size="icon-sm"
                className="absolute top-2 right-2 size-8 rounded-full border-0 bg-black/50 text-white shadow-none hover:bg-black/50 hover:text-white hover:opacity-70"
                onClick={() => removeAt(activeIndex)}
                aria-label="Remove media"
              >
                <XIcon className="size-4" />
              </Button>

              {activeItem?.kind === 'image' ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="absolute inset-x-2 bottom-2 z-10 h-8 gap-1.5 bg-black/55 text-white shadow-none hover:bg-black/70 hover:text-white"
                  onClick={() => {
                    if (activeImageId) setCropImageId(activeImageId)
                  }}
                >
                  <CropIcon className="size-3.5" aria-hidden="true" />
                  Crop
                </Button>
              ) : null}
            </div>

            {!activeIsYoutube ? (
              <div className="flex rounded-lg bg-muted p-1">
                {FIT_MODES.map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFitMode(mode)}
                    className={cn(
                      'flex-1 cursor-pointer rounded-md px-2 py-1.5 text-xs font-semibold capitalize transition-colors',
                      activeFitMode === mode
                        ? 'bg-white text-foreground shadow-sm dark:bg-zinc-700 dark:text-foreground'
                        : 'bg-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="flex min-w-0 max-w-full gap-2 overflow-x-auto overscroll-x-contain pb-1">
              <button
                type="button"
                onClick={() => setGalleryOpen(true)}
                className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-border bg-muted/40 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Add another photo or video"
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                <span className="text-xs font-medium">Add</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setYoutubeError(null)
                  setYoutubeOpen(true)
                }}
                className="flex size-16 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-dashed border-border bg-muted/40 text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Add YouTube video"
              >
                <CirclePlayIcon className="size-4 text-[#FF0000]" aria-hidden="true" />
                <span className="text-xs font-medium">YouTube</span>
              </button>

              {media.map((item, index) => {
                const isActive = index === activeIndex
                const src = thumbSrc(siteId, item)
                const fitMode =
                  item.kind !== 'youtube' && item.fitMode === 'fit'
                    ? 'fit'
                    : 'cover'
                const isPlayable =
                  item.kind === 'video' || item.kind === 'youtube'

                return (
                  <div
                    key={mediaKey(item, index)}
                    className={cn(
                      'group/thumb relative size-16 shrink-0 overflow-hidden rounded-lg border-2 transition-colors',
                      isActive
                        ? 'border-foreground'
                        : 'border-transparent hover:border-border',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveIndex(index)}
                      className="size-full cursor-pointer"
                      aria-label={
                        item.kind === 'youtube'
                          ? `View YouTube video ${index + 1}`
                          : item.kind === 'video'
                            ? `View video ${index + 1}`
                            : `View image ${index + 1}`
                      }
                      aria-current={isActive ? 'true' : undefined}
                    >
                      {src ? (
                        <img
                          src={src}
                          alt=""
                          className={cn(
                            'size-full',
                            fitMode === 'cover'
                              ? 'object-cover'
                              : 'object-contain bg-muted/50',
                          )}
                        />
                      ) : (
                        <div className="flex size-full items-center justify-center bg-muted/30 text-muted-foreground">
                          {isPlayable ? (
                            <VideoIcon className="size-4" aria-hidden="true" />
                          ) : (
                            <ImageIcon className="size-4" aria-hidden="true" />
                          )}
                        </div>
                      )}
                      {isPlayable ? (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/20">
                          <span
                            className={cn(
                              'flex size-5 items-center justify-center rounded-full text-white',
                              item.kind === 'youtube'
                                ? 'bg-[#FF0000]'
                                : 'bg-black/55',
                            )}
                          >
                            <PlayIcon
                              className="size-2.5 fill-current"
                              aria-hidden="true"
                            />
                          </span>
                        </span>
                      ) : null}
                    </button>

                    {media.length > 1 ? (
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-0.5 bg-black/45 p-0.5 opacity-0 transition-opacity group-hover/thumb:opacity-100 group-focus-within/thumb:opacity-100">
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon-sm"
                          className="size-5"
                          disabled={index === 0}
                          onClick={() => move(index, -1)}
                          aria-label="Move media left"
                        >
                          <ChevronLeftIcon className="size-3" />
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="icon-sm"
                          className="size-5"
                          disabled={index === media.length - 1}
                          onClick={() => move(index, 1)}
                          aria-label="Move media right"
                        >
                          <ChevronRightIcon className="size-3" />
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      <MediaPickerDialog
        open={galleryOpen}
        siteId={siteId}
        cropType="product"
        allowVideo
        onComplete={handleAddImage}
        onVideoSelected={handleAddVideo}
        onCancel={() => setGalleryOpen(false)}
      />

      <Dialog
        open={youtubeOpen}
        onOpenChange={(open) => {
          setYoutubeOpen(open)
          if (!open) {
            setYoutubeUrl('')
            setYoutubeError(null)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CirclePlayIcon className="size-5 text-[#FF0000]" aria-hidden="true" />
              Add YouTube video
            </DialogTitle>
            <DialogDescription>
              Paste a YouTube watch, share, Shorts, or embed link.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              value={youtubeUrl}
              onChange={(e) => {
                setYoutubeUrl(e.target.value)
                if (youtubeError) setYoutubeError(null)
              }}
              placeholder="https://www.youtube.com/watch?v=..."
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddYoutube()
                }
              }}
            />
            {youtubeError ? (
              <p className="text-sm text-destructive">{youtubeError}</p>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setYoutubeOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleAddYoutube}>
              Add video
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MediaCropDialog
        siteId={siteId}
        imageId={cropImageId}
        cropType="product"
        onComplete={handleCropComplete}
        onClose={() => setCropImageId(null)}
      />
    </>
  )
}

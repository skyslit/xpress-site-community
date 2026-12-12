import { CropIcon, ImageIcon, VideoIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { getSiteAssetUrl } from '@/features/sites/lib/collections'
import {
  adminSiteVideoProps,
  siteVideoPreviewUrl,
  siteVideoThumbnailUrl,
} from '@/features/sites/lib/site-video-cdn'
import { MediaCropDialog } from '../../components/media/MediaCropStep'
import { MediaPickerDialog } from '../../components/media/MediaPickerDialog'
import type { BlockImageValue, BlockMediaValue } from '../lib/block-media'
import { useSiteEditorCanvas } from '../context/SiteEditorContext'

/** Plain hit-target for dashed editable text (not a chrome Button). */
export function EditableText({
  value,
  label = 'text',
  className,
  onClick,
}: {
  value: string
  label?: string
  className?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Edit ${label}`}
      className={cn(
        'w-full rounded border border-dashed border-border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      {value || <span className="text-muted-foreground">Edit {label}</span>}
    </button>
  )
}

type BlockMediaPickerBase = {
  siteId: string
  imageId?: string | null
  originalImageId?: string | null
  label?: string
  className?: string
  cropType?: string
}

type BlockMediaPickerImageOnly = BlockMediaPickerBase & {
  allowVideo?: false
  videoId?: never
  onChange: (value: BlockImageValue | null) => void
}

type BlockMediaPickerWithVideo = BlockMediaPickerBase & {
  allowVideo: true
  videoId?: string | null
  onChange: (value: BlockMediaValue) => void
}

export function BlockMediaPicker(props: BlockMediaPickerImageOnly | BlockMediaPickerWithVideo) {
  const {
    siteId,
    imageId,
    originalImageId,
    allowVideo = false,
    label = 'Image',
    className,
    cropType = 'banner',
    onChange,
  } = props
  const videoId = allowVideo ? props.videoId : null
  const { imageDeviceMode } = useSiteEditorCanvas()
  const [open, setOpen] = useState(false)
  const [cropImageId, setCropImageId] = useState<string | null>(null)
  const imageSrc = getSiteAssetUrl(siteId, imageId)
  const videoSrc = videoId ? siteVideoPreviewUrl(siteId, videoId) : null
  const videoPoster = videoId ? siteVideoThumbnailUrl(siteId, videoId) : null
  const hasMedia = Boolean(imageSrc || videoSrc)
  const canRemove = imageDeviceMode === 'desktop'

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={hasMedia ? `Change ${label}` : `Add ${label}`}
          className={cn(
            'relative flex aspect-video w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-xl bg-muted text-muted-foreground transition-colors hover:bg-muted/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            hasMedia && 'hover:opacity-90',
            className,
          )}
        >
          {videoSrc ? (
            <video
              {...adminSiteVideoProps}
              src={videoSrc}
              poster={videoPoster || undefined}
              muted
              className="absolute inset-0 size-full object-cover"
            />
          ) : imageSrc ? (
            <img src={imageSrc} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <>
              {allowVideo ? (
                <VideoIcon className="size-8" aria-hidden="true" />
              ) : (
                <ImageIcon className="size-8" aria-hidden="true" />
              )}
              <span className="text-xs">{label}</span>
            </>
          )}
        </button>
        {hasMedia ? (
          <>
            {canRemove ? (
              <button
                type="button"
                aria-label={`Remove ${label}`}
                className="absolute top-2 right-2 z-10 flex size-7 items-center justify-center rounded-full border border-border bg-background/95 text-foreground shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onChange(null)}
              >
                <XIcon className="size-3.5" />
              </button>
            ) : null}
            {imageSrc && imageId && !videoId ? (
              <button
                type="button"
                aria-label={`Crop ${label}`}
                className="absolute inset-x-2 bottom-2 z-10 flex h-8 items-center justify-center gap-1.5 rounded-md bg-black/55 text-sm font-medium text-white shadow-none hover:bg-black/70"
                onClick={() => setCropImageId(originalImageId || imageId)}
              >
                <CropIcon className="size-3.5" aria-hidden="true" />
                Crop
              </button>
            ) : null}
          </>
        ) : null}
      </div>
      <MediaPickerDialog
        open={open}
        siteId={siteId}
        cropType={cropType}
        imageDeviceMode={imageDeviceMode}
        allowVideo={allowVideo}
        onComplete={(result) => {
          onChange({
            imageId: result.croppedImageId,
            originalImageId: result.originalImageId,
          })
          setOpen(false)
        }}
        onVideoSelected={
          props.allowVideo
            ? (id) => {
                props.onChange({ videoId: id })
                setOpen(false)
              }
            : undefined
        }
        onCancel={() => setOpen(false)}
      />
      <MediaCropDialog
        siteId={siteId}
        imageId={cropImageId}
        cropType={cropType}
        imageDeviceMode={imageDeviceMode}
        onComplete={(result) => {
          onChange({
            imageId: result.croppedImageId,
            originalImageId: result.originalImageId,
          })
        }}
        onClose={() => setCropImageId(null)}
      />
    </>
  )
}

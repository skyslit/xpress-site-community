import { useDropzone, type FileRejection } from 'react-dropzone'
import { UploadIcon } from 'lucide-react'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import {
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SECONDS,
} from '@/features/sites/api/site-videos.schemas'
import { ACCEPTED_VIDEO_MIME, isVideoFile } from './video-accept'
import { ACCEPTED_IMAGE_MIME, MAX_UPLOAD_BYTES } from './crop/types'

type MediaDropzoneProps = {
  disabled?: boolean
  /** When false (default), only images are accepted. */
  allowVideo?: boolean
  onFile: (file: File) => void
}

export const MediaDropzone = ({
  disabled = false,
  allowVideo = false,
  onFile,
}: MediaDropzoneProps) => {
  const imageMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024))
  const videoMb = Math.round(MAX_VIDEO_BYTES / (1024 * 1024))
  const accept = allowVideo
    ? { ...ACCEPTED_IMAGE_MIME, ...ACCEPTED_VIDEO_MIME }
    : ACCEPTED_IMAGE_MIME

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    disabled,
    multiple: false,
    accept,
    maxSize: allowVideo ? MAX_VIDEO_BYTES : MAX_UPLOAD_BYTES,
    onDrop: (accepted: File[], rejected: FileRejection[]) => {
      if (rejected.length > 0) {
        const rejection = rejected[0]
        const file = rejection?.file
        const code = rejection?.errors[0]?.code
        if (code === 'file-too-large') {
          toast.error(
            allowVideo && file && isVideoFile(file)
              ? `Video too large (max ${videoMb}MB)`
              : `Image too large (max ${imageMb}MB)`,
          )
        } else if (code === 'file-invalid-type') {
          toast.error(
            allowVideo
              ? 'Use a photo (JPEG, PNG, WebP, GIF, HEIC) or video (MP4, MOV, WebM, M4V)'
              : 'Use a photo (JPEG, PNG, WebP, GIF, HEIC)',
          )
        } else {
          toast.error('Could not accept that file')
        }
        return
      }

      const file = accepted[0]
      if (!file) return

      if (allowVideo && isVideoFile(file)) {
        onFile(file)
        return
      }

      if (file.size > MAX_UPLOAD_BYTES) {
        toast.error(`Image too large (max ${imageMb}MB)`)
        return
      }
      onFile(file)
    },
  })

  return (
    <div
      {...getRootProps()}
      className={cn(
        'flex h-full min-h-0 w-full flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/20 px-4 py-8 text-center transition-colors sm:px-6 sm:py-12',
        isDragActive && 'border-action bg-action/5',
        disabled
          ? 'pointer-events-none opacity-50'
          : 'hover:bg-muted/40 active:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
      )}
    >
      <input {...getInputProps()} />
      <span className="flex size-12 items-center justify-center rounded-lg bg-action/10 text-action">
        <UploadIcon className="size-5" aria-hidden="true" />
      </span>
      <p className="text-xs font-medium text-foreground sm:text-sm">
        {isDragActive ? (
          allowVideo ? (
            'Drop photo or video here'
          ) : (
            'Drop photo here'
          )
        ) : (
          <>
            <span className="sm:hidden">
              {allowVideo ? 'Tap to choose a photo or video' : 'Tap to choose a photo'}
            </span>
            <span className="hidden sm:inline">
              Drag & drop or choose from device
            </span>
          </>
        )}
      </p>
      <p className="text-[11px] text-muted-foreground sm:text-xs">
        {allowVideo
          ? `Photos max ${imageMb}MB · Videos max ${videoMb}MB / ${MAX_VIDEO_DURATION_SECONDS}s`
          : `Photos max ${imageMb}MB`}
      </p>
    </div>
  )
}

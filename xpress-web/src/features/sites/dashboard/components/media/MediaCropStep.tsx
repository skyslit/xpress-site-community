import { useEffect, useRef, useState } from 'react'
import { Cropper, type CropperRef } from 'react-advanced-cropper'
import 'react-advanced-cropper/dist/style.css'
import { Loader2Icon } from 'lucide-react'
import { toast } from 'sonner'
import { apiErrorMessage } from '@/lib/http/errors'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { fetchSiteFileForCrop } from '@/features/sites/api/site-files.api'
import { getCropAspect } from './crop/aspect-ratios'
import { getCroppedImage } from './crop/get-cropped-image'
import {
  useSiteMediaUsage,
  useUploadSiteFile,
} from '../../hooks/useSiteFiles'
import {
  ImageDeviceUploadBanner,
  type ImageDeviceUploadMode,
} from './ImageDeviceUploadBanner'
import { isMediaQuotaError } from './media-quota'
import { StorageFullModal } from './StorageFullModal'

export type MediaPickerResult = {
  croppedImageId: string
  originalImageId: string
}

type MediaCropStepProps = {
  siteId: string
  imageId: string
  originalImageId: string
  imageSrc: string
  cropImageSrc: string
  cropType: string
  imageDeviceMode?: ImageDeviceUploadMode
  initialMode?: MediaCropStepMode
  onComplete: (result: MediaPickerResult) => void
  onBack: () => void
  onQuotaExceeded: () => void
}

type MediaCropStepMode = 'preview' | 'crop'

export const MediaCropStep = ({
  siteId,
  imageId,
  originalImageId,
  imageSrc,
  cropImageSrc,
  cropType,
  imageDeviceMode,
  initialMode = 'preview',
  onComplete,
  onBack,
  onQuotaExceeded,
}: MediaCropStepProps) => {
  const uploadFile = useUploadSiteFile(siteId)
  const cropperRef = useRef<CropperRef>(null)
  const [mode, setMode] = useState<MediaCropStepMode>(initialMode)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async () => {
    if (!cropperRef.current) return
    setSubmitting(true)
    try {
      const file = await getCroppedImage(cropperRef.current, cropType)
      const result = await uploadFile.mutateAsync({
        file,
        options: {
          ghostImage: true,
          originalImageId,
        },
      })
      onComplete({
        croppedImageId: result.fileId,
        originalImageId,
      })
    } catch (error) {
      if (isMediaQuotaError(error)) {
        onQuotaExceeded()
        return
      }
      toast.error(apiErrorMessage(error, 'Failed to upload cropped image'))
    } finally {
      setSubmitting(false)
    }
  }

  const isPreview = mode === 'preview'

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <DialogHeader className="shrink-0 space-y-1.5 border-b border-border px-4 py-3.5 pr-12 text-left sm:py-4">
        <DialogTitle>{isPreview ? 'Preview image' : 'Crop image'}</DialogTitle>
        <DialogDescription className="text-pretty">
          {isPreview
            ? 'Use it as is, or adjust the crop.'
            : 'Drag to reposition, resize the frame, then save the crop.'}
        </DialogDescription>
      </DialogHeader>

      {imageDeviceMode ? (
        <div className="flex shrink-0 justify-center px-4 py-2.5">
          <ImageDeviceUploadBanner mode={imageDeviceMode} />
        </div>
      ) : null}

      {isPreview ? (
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-muted p-4">
          <img
            src={imageSrc}
            alt="Selected image preview"
            className="max-h-full max-w-full rounded-lg object-contain shadow-sm"
          />
        </div>
      ) : (
        <div className="relative min-h-0 flex-1 overflow-hidden touch-none bg-muted">
          <Cropper
            ref={cropperRef}
            src={cropImageSrc}
            className="h-full w-full"
            defaultSize={({ imageSize }) => {
              if (cropType === 'size-chart') return imageSize
              const aspectRatio = getCropAspect(cropType)
              return imageSize.width / imageSize.height > aspectRatio
                ? { width: imageSize.height * aspectRatio, height: imageSize.height }
                : { width: imageSize.width, height: imageSize.width / aspectRatio }
            }}
            stencilProps={{
              resizable: true,
              movable: true,
              rotatable: true,
              scalable: true,
              zoomable: true,
              zoomOnWheel: true,
              zoomOnPinch: true,
            }}
          />
        </div>
      )}

      <DialogFooter className="shrink-0 border-t border-border px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex w-full gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11 flex-1"
            disabled={submitting}
            onClick={isPreview ? onBack : () => setMode('preview')}
          >
            Back
          </Button>
          {isPreview ? (
            <>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 flex-1"
                onClick={() => setMode('crop')}
              >
                Adjust crop
              </Button>
              <Button
                type="button"
                className="min-h-11 flex-1"
                onClick={() =>
                  onComplete({
                    croppedImageId: imageId,
                    originalImageId,
                  })
                }
              >
                Use photo
              </Button>
            </>
          ) : (
            <Button
              type="button"
              className="min-h-11 flex-1"
              loading={submitting}
              onClick={() => void handleSubmit()}
            >
              {submitting ? 'Uploading…' : 'Save crop'}
            </Button>
          )}
        </div>
      </DialogFooter>
    </div>
  )
}

type MediaCropDialogProps = {
  siteId: string
  imageId: string | null
  cropType: string
  imageDeviceMode?: ImageDeviceUploadMode
  onComplete: (result: MediaPickerResult) => void
  onClose: () => void
}

export const MediaCropDialog = ({
  siteId,
  imageId,
  cropType,
  imageDeviceMode,
  onComplete,
  onClose,
}: MediaCropDialogProps) => {
  const [cropSource, setCropSource] = useState<{
    imageId: string
    imageSrc: string
  } | null>(null)
  const [storageFullOpen, setStorageFullOpen] = useState(false)
  const mediaUsageQuery = useSiteMediaUsage(siteId, storageFullOpen)

  const openQuotaModal = () => {
    setStorageFullOpen(true)
  }

  useEffect(() => {
    if (!imageId) {
      setCropSource(null)
      return
    }

    let cancelled = false
    let objectUrl: string | null = null
    setCropSource(null)

    void fetchSiteFileForCrop(siteId, imageId)
      .then(({ blob, sourceFileId }) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setCropSource({ imageId: sourceFileId, imageSrc: objectUrl })
      })
      .catch(() => {
        if (cancelled) return
        toast.error('Failed to load image for cropping')
        onClose()
      })

    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [imageId, siteId])

  if (!imageId) return null

  return (
    <>
      <Dialog
        open
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onClose()
        }}
      >
        <DialogContent className="flex h-[min(88dvh,720px)] w-[calc(100%-1.5rem)] max-w-xl flex-col gap-0 overflow-hidden p-0 data-open:zoom-in-100 data-closed:zoom-out-100 sm:h-[min(78dvh,620px)] sm:w-full sm:max-w-3xl">
          {cropSource ? (
            <MediaCropStep
              siteId={siteId}
              imageId={cropSource.imageId}
              originalImageId={cropSource.imageId}
              imageSrc={cropSource.imageSrc}
              cropImageSrc={cropSource.imageSrc}
              cropType={cropType}
              imageDeviceMode={imageDeviceMode}
              initialMode="crop"
              onComplete={(result) => {
                onComplete(result)
                onClose()
              }}
              onBack={onClose}
              onQuotaExceeded={openQuotaModal}
            />
          ) : (
            <div className="flex min-h-64 flex-1 items-center justify-center">
              <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
            </div>
          )}
        </DialogContent>
      </Dialog>

      <StorageFullModal
        open={storageFullOpen}
        usage={mediaUsageQuery.data ?? null}
        onClose={() => setStorageFullOpen(false)}
      />
    </>
  )
}

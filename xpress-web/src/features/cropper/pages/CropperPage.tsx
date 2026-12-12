import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Cropper, type CropperRef } from 'react-advanced-cropper'
import 'react-advanced-cropper/dist/style.css'
import { Loader2Icon } from 'lucide-react'
import { usePageTitle } from '@/app/router/usePageTitle'
import {
  fetchSiteFileForCrop,
  uploadSiteFile,
} from '@/features/sites/api/site-files.api'
import { getCropAspect } from '@/features/sites/dashboard/components/media/crop/aspect-ratios'
import { getCroppedImage } from '@/features/sites/dashboard/components/media/crop/get-cropped-image'
import {
  bootstrapCropperSession,
  readCropperUrlParams,
} from '../bootstrap-cropper-session'

const notifyCropComplete = (uploadedFileId: string) => {
  const payload = JSON.stringify({
    type: 'CROP_COMPLETE',
    uploadedFileId,
    uploadSuccess: true,
  })

  if (window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(payload)
    return
  }

  alert(`Crop and upload completed successfully! File ID: ${uploadedFileId}`)
}

export const CropperPage = () => {
  usePageTitle('Crop Image')

  const [searchParams] = useSearchParams()
  const params = readCropperUrlParams(searchParams)

  const cropperRef = useRef<CropperRef>(null)
  const objectUrlRef = useRef<string | null>(null)

  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [sourceFileId, setSourceFileId] = useState<string | null>(null)
  const [imageLoading, setImageLoading] = useState(true)
  const [imageError, setImageError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isAspectRatioLocked, setIsAspectRatioLocked] = useState(true)

  const loadImage = useCallback(async (siteId: string, imageId: string) => {
    try {
      setImageLoading(true)
      setImageError(null)

      const { blob, sourceFileId: resolvedSourceId } = await fetchSiteFileForCrop(
        siteId,
        imageId,
      )

      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
      }

      const url = URL.createObjectURL(blob)
      objectUrlRef.current = url
      setImageUrl(url)
      setSourceFileId(resolvedSourceId)
    } catch (error) {
      console.error('Error fetching image:', error)
      setImageError(
        error instanceof Error ? error.message : 'Failed to fetch image',
      )
    } finally {
      setImageLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!params.siteId || !params.imageId) {
      setImageError('Missing siteId or imageId parameters')
      setImageLoading(false)
      return
    }

    if (!bootstrapCropperSession(params)) {
      setImageError('Missing accessToken or refreshToken')
      setImageLoading(false)
      return
    }

    void loadImage(params.siteId, params.imageId)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional one-shot
  }, [])

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current)
      }
    }
  }, [])

  const handleChange = useCallback(() => {
    setIsAspectRatioLocked((prev) => (prev ? false : prev))
  }, [])

  const onUpload = async () => {
    if (!cropperRef.current || !params.siteId || !sourceFileId) return

    setIsSubmitting(true)
    try {
      const file = await getCroppedImage(cropperRef.current, params.cropType)
      const result = await uploadSiteFile(params.siteId, file, {
        ghostImage: true,
        originalImageId: sourceFileId,
      })

      if (!result.success || !result.fileId) {
        throw new Error('Upload response indicates failure')
      }

      notifyCropComplete(result.fileId)
    } catch (error) {
      console.error('Error uploading cropped image:', error)
      alert(
        `Error: ${error instanceof Error ? error.message : 'Failed to upload cropped image'}`,
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  if (imageLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-muted/40">
        <div className="text-center">
          <Loader2Icon className="mx-auto mb-4 size-10 animate-spin text-foreground" />
          <p className="text-muted-foreground">Loading image...</p>
        </div>
      </div>
    )
  }

  if (imageError) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-muted/40">
        <div className="max-w-md p-6 text-center">
          <h1 className="mb-2 text-xl font-semibold text-foreground">
            Error loading image
          </h1>
          <p className="mb-4 text-muted-foreground">{imageError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-foreground px-6 py-2 text-background transition-opacity hover:opacity-90"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  if (!imageUrl) {
    return (
      <div className="flex min-h-svh items-center justify-center bg-muted/40">
        <p className="text-muted-foreground">No image to display</p>
      </div>
    )
  }

  const cropLabel =
    params.cropType.charAt(0).toUpperCase() + params.cropType.slice(1)

  return (
    <div className="flex min-h-svh flex-col bg-muted/40">
      <div className="border-b bg-background px-4 py-3">
        <h1 className="text-lg font-semibold text-foreground">
          Crop Image - {cropLabel}
        </h1>
      </div>

      <div className="relative min-h-[400px] flex-1 bg-background">
        <Cropper
          ref={cropperRef}
          src={imageUrl}
          className="h-full min-h-[400px] w-full"
          onChange={handleChange}
          stencilProps={{
            aspectRatio: isAspectRatioLocked
              ? getCropAspect(params.cropType)
              : undefined,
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

      <div className="sticky bottom-0 border-t bg-background p-4 pb-[max(2.25rem,env(safe-area-inset-bottom))] shadow-lg">
        <button
          type="button"
          onClick={() => void onUpload()}
          disabled={isSubmitting}
          className={`mb-4 w-full rounded-lg px-6 py-3 font-semibold text-white transition-colors ${
            isSubmitting
              ? 'cursor-not-allowed bg-muted-foreground'
              : 'bg-black hover:bg-neutral-900 active:bg-neutral-950'
          }`}
        >
          {isSubmitting ? (
            <span className="inline-flex items-center justify-center gap-2">
              <Loader2Icon className="size-5 animate-spin" />
              Processing...
            </span>
          ) : (
            'Upload Crop'
          )}
        </button>
      </div>
    </div>
  )
}

export default CropperPage

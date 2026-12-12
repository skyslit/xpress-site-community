import type { CropperRef } from 'react-advanced-cropper'

const MAX_CROP_EDGE = 2048

/** Export crop from cropper: logo → PNG; others → JPEG over white, edge capped at 2048. */
export const getCroppedImage = async (
  cropper: CropperRef,
  cropType: string,
): Promise<File> => {
  const isLogo = cropType.toLowerCase() === 'logo'
  const canvas = cropper.getCanvas({
    maxWidth: MAX_CROP_EDGE,
    maxHeight: MAX_CROP_EDGE,
    ...(isLogo ? {} : { fillColor: '#ffffff' }),
  })
  if (!canvas) throw new Error('Failed to export cropped image')

  const mimeType = isLogo ? 'image/png' : 'image/jpeg'
  const extension = isLogo ? 'png' : 'jpeg'

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new Error('Failed to export cropped image'))
      },
      mimeType,
      isLogo ? undefined : 0.92,
    )
  })

  return new File([blob], `cropped_${Date.now()}.${extension}`, {
    type: mimeType,
  })
}

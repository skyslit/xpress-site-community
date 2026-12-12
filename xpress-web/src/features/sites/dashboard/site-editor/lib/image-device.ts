export type ImageDeviceMode = 'desktop' | 'tab' | 'mobile'

export type PreviewSize = 'SM' | 'MD' | 'LG'

type ImageIdFieldKey = 'imageId' | 'imageId_tab' | 'imageId_mobile'

type OriginalImageIdFieldKey =
  | 'originalImageId'
  | 'originalImageId_tab'
  | 'originalImageId_mobile'

type CategoryImageOverridesFieldKey =
  | 'categoryImageOverrides'
  | 'categoryImageOverrides_tab'
  | 'categoryImageOverrides_mobile'

const PREVIEW_SIZE_BY_MODE: Record<ImageDeviceMode, PreviewSize> = {
  desktop: 'LG',
  tab: 'MD',
  mobile: 'SM',
}

const MODE_BY_PREVIEW_SIZE: Record<PreviewSize, ImageDeviceMode> = {
  LG: 'desktop',
  MD: 'tab',
  SM: 'mobile',
}

const CROP_TYPE_BY_MODE: Record<ImageDeviceMode, 'monitor' | 'grid' | 'gallery'> = {
  desktop: 'monitor',
  tab: 'grid',
  mobile: 'gallery',
}

function getImageFieldKey(mode: ImageDeviceMode): ImageIdFieldKey {
  if (mode === 'tab') return 'imageId_tab'
  if (mode === 'mobile') return 'imageId_mobile'
  return 'imageId'
}

function getOriginalImageFieldKey(mode: ImageDeviceMode): OriginalImageIdFieldKey {
  if (mode === 'tab') return 'originalImageId_tab'
  if (mode === 'mobile') return 'originalImageId_mobile'
  return 'originalImageId'
}

export function getCategoryImageOverridesFieldKey(
  mode: ImageDeviceMode,
): CategoryImageOverridesFieldKey {
  if (mode === 'tab') return 'categoryImageOverrides_tab'
  if (mode === 'mobile') return 'categoryImageOverrides_mobile'
  return 'categoryImageOverrides'
}

export function resolveImageId(
  data: Record<string, unknown>,
  mode: ImageDeviceMode,
): string | null {
  const modeId = data[getImageFieldKey(mode)]
  if (typeof modeId === 'string' && modeId) return modeId
  if (mode === 'desktop') return null
  const desktopId = data.imageId
  return typeof desktopId === 'string' && desktopId ? desktopId : null
}

export function resolveOriginalImageId(
  data: Record<string, unknown>,
  mode: ImageDeviceMode,
): string | null {
  const originalId = data[getOriginalImageFieldKey(mode)]
  if (typeof originalId === 'string' && originalId) return originalId
  return resolveImageId(data, mode)
}

export function applyImageChange<T extends Record<string, unknown>>(
  data: T,
  mode: ImageDeviceMode,
  value: { imageId: string; originalImageId: string } | null,
): T {
  const imageKey = getImageFieldKey(mode)
  const originalKey = getOriginalImageFieldKey(mode)
  if (!value) {
    return { ...data, [imageKey]: null, [originalKey]: null }
  }
  return {
    ...data,
    [imageKey]: value.imageId,
    [originalKey]: value.originalImageId,
  }
}

export function previewSizeToImageDeviceMode(size: PreviewSize): ImageDeviceMode {
  return MODE_BY_PREVIEW_SIZE[size]
}

export function imageDeviceModeToPreviewSize(mode: ImageDeviceMode): PreviewSize {
  return PREVIEW_SIZE_BY_MODE[mode]
}

export function deviceCropType(mode: ImageDeviceMode): 'monitor' | 'grid' | 'gallery' {
  return CROP_TYPE_BY_MODE[mode]
}

export function resolveCategoryOverrideImageId(
  data: Record<string, unknown>,
  categoryId: string,
  mode: ImageDeviceMode,
  bannerImageId: string | null,
): string | null {
  const modeOverrides = data[getCategoryImageOverridesFieldKey(mode)] as
    | Record<string, string | null | undefined>
    | undefined
  const desktopOverrides = data.categoryImageOverrides as
    | Record<string, string | null | undefined>
    | undefined
  return (
    modeOverrides?.[categoryId] ||
    desktopOverrides?.[categoryId] ||
    bannerImageId ||
    null
  )
}

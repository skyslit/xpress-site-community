import {
  applyImageChange,
  type ImageDeviceMode,
} from './image-device'

export type BlockImageValue = { imageId: string; originalImageId: string }

/** Image crop result, video pick, or clear. Video and image are mutually exclusive. */
export type BlockMediaValue = BlockImageValue | { videoId: string } | null

/** Apply image or video pick; clears the opposing media fields. */
export function applyMediaChange<T extends Record<string, unknown>>(
  data: T,
  mode: ImageDeviceMode,
  value: BlockMediaValue,
): T {
  if (!value) {
    return { ...applyImageChange(data, mode, null), videoId: null }
  }
  if ('videoId' in value) {
    return {
      ...data,
      videoId: value.videoId,
      imageId: null,
      originalImageId: null,
      imageId_tab: null,
      originalImageId_tab: null,
      imageId_mobile: null,
      originalImageId_mobile: null,
    }
  }
  return { ...applyImageChange(data, mode, value), videoId: null }
}

export function resolveVideoId(data: Record<string, unknown>): string | null {
  const id = data.videoId
  return typeof id === 'string' && id ? id : null
}

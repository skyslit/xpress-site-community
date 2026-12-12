import { applySession } from '@/lib/http/refresh'

export type CropperUrlParams = {
  siteId: string
  imageId: string
  cropType: string
  accessToken: string
  refreshToken: string
}

export const readCropperUrlParams = (
  search: string | URLSearchParams = window.location.search,
): CropperUrlParams => {
  const params =
    typeof search === 'string' ? new URLSearchParams(search) : search

  return {
    siteId: params.get('siteId')?.trim() ?? '',
    imageId: params.get('imageId')?.trim() ?? '',
    cropType: params.get('cropType')?.trim() || 'logo',
    accessToken: params.get('accessToken')?.trim() ?? '',
    refreshToken: params.get('refreshToken')?.trim() ?? '',
  }
}

/** Applies query tokens when present. Returns whether a session was applied. */
export const bootstrapCropperSession = (
  params: Pick<CropperUrlParams, 'accessToken' | 'refreshToken'>,
): boolean => {
  if (!params.accessToken || !params.refreshToken) {
    return false
  }
  applySession(params.accessToken, params.refreshToken)
  return true
}

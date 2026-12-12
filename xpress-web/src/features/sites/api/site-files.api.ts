import { client } from '@/lib/http/client'
import {
  siteFileCropsResponseSchema,
  siteFileUploadResponseSchema,
  siteFilesDeleteResponseSchema,
  siteFilesListResponseSchema,
  stockPhotosResponseSchema,
} from './collections.schemas'

export type DeleteSiteFilesOptions = {
  fileIds: string[]
  includeCrops: boolean
}

export type ListSiteFilesParams = {
  page?: number
  limit?: number
}

export type UploadSiteFileOptions = {
  ghostImage?: boolean
  originalImageId?: string
}

/** Load site file bytes via api-server (Bearer + refresh). */
export const fetchSiteFileBlob = async (siteId: string, fileId: string) => {
  const { data } = await client.get<Blob>(`/sites/v1/files/${fileId}`, {
    params: { siteId },
    responseType: 'blob',
  })
  return data
}

/** Load crop source bytes; ghost files resolve to the original upload. */
export const fetchSiteFileForCrop = async (siteId: string, fileId: string) => {
  const response = await client.get<Blob>(`/sites/v1/files/${fileId}`, {
    params: { siteId, forCrop: 1 },
    responseType: 'blob',
  })
  const sourceFileId = response.headers['x-source-file-id']
  if (typeof sourceFileId !== 'string' || !sourceFileId) {
    throw new Error('Missing X-Source-File-Id')
  }
  return { blob: response.data, sourceFileId }
}

export const uploadSiteFile = async (
  siteId: string,
  file: File,
  options: UploadSiteFileOptions = {},
) => {
  const formData = new FormData()
  formData.append('file', file)
  if (options.ghostImage) {
    formData.append('ghostImage', 'true')
  }
  if (options.originalImageId) {
    formData.append('originalImageId', options.originalImageId)
  }

  const { data } = await client.post('/sites/v1/files', formData, {
    params: { siteId },
  })
  return siteFileUploadResponseSchema.parse(data)
}

export const listSiteFiles = async (
  siteId: string,
  params: ListSiteFilesParams = {},
) => {
  const { data } = await client.get('/sites/v1/files', {
    params: {
      siteId,
      page: params.page ?? 1,
      limit: params.limit ?? 50,
    },
  })
  return siteFilesListResponseSchema.parse(data)
}

export const listSiteFileCrops = async (siteId: string, fileId: string) => {
  const { data } = await client.get(`/sites/v1/files/${fileId}/crops`, {
    params: { siteId },
  })
  return siteFileCropsResponseSchema.parse(data)
}

export const deleteSiteFiles = async (
  siteId: string,
  options: DeleteSiteFilesOptions,
) => {
  const { data } = await client.post(
    '/sites/v1/files/delete',
    {
      fileIds: options.fileIds,
      includeCrops: options.includeCrops,
    },
    { params: { siteId } },
  )
  return siteFilesDeleteResponseSchema.parse(data)
}

export const searchStockPhotos = async (siteId: string, query: string) => {
  const { data } = await client.get('/sites/v1/stock-photos', {
    params: { siteId, query },
  })
  return stockPhotosResponseSchema.parse(data)
}

export type SiteMediaUsage = {
  usedBytes: number
  limitBytes: number
  plan: string
}

export const fetchSiteMediaUsage = async (
  siteId: string,
): Promise<SiteMediaUsage> => {
  const { data } = await client.get('/sites/v1/media-usage', {
    params: { siteId },
  })
  return {
    usedBytes: Number(data.usedBytes) || 0,
    limitBytes: Number(data.limitBytes) || 0,
    plan: typeof data.plan === 'string' ? data.plan : 'trial',
  }
}

export const formatBytesShort = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B'
  const gb = 1024 ** 3
  const mb = 1024 ** 2
  if (bytes >= gb) return `${(bytes / gb).toFixed(2)} GB`
  if (bytes >= mb) return `${(bytes / mb).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${Math.round(bytes)} B`
}

import { client } from '@/lib/http/client'
import {
  productExportActiveResponseSchema,
  productExportJobResponseSchema,
  type ProductExportJob,
} from './product-export.schemas'

export const MAX_PRODUCT_EXPORT_SELECTED = 500

export type ProductExportSource = 'published' | 'unpublished'
export type ProductExportMode = 'all' | 'selected'

export type StartProductExportInput = {
  source: ProductExportSource
  mode: ProductExportMode
  productIds?: string[]
}

export const startProductExport = async (
  siteId: string,
  input: StartProductExportInput,
): Promise<ProductExportJob> => {
  const { data } = await client.post(
    '/sites/v1/store/manage/products/export',
    input,
    { params: { siteId } },
  )
  return productExportJobResponseSchema.parse(data).job
}

export const fetchProductExportJob = async (
  siteId: string,
  jobId: string,
): Promise<ProductExportJob> => {
  const { data } = await client.get(`/sites/v1/store/manage/products/export/${jobId}`, {
    params: { siteId },
  })
  return productExportJobResponseSchema.parse(data).job
}

export const fetchActiveProductExportJob = async (
  siteId: string,
): Promise<ProductExportJob | null> => {
  const { data } = await client.get('/sites/v1/store/manage/products/export/active', {
    params: { siteId },
  })
  return productExportActiveResponseSchema.parse(data).job
}

export const downloadProductExportCsv = async (siteId: string, jobId: string) => {
  const { data } = await client.get(
    `/sites/v1/store/manage/products/export/${jobId}/download`,
    {
      params: { siteId },
      responseType: 'blob',
    },
  )
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'xpress-products-export.csv'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

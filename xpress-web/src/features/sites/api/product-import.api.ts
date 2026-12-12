import { client } from '@/lib/http/client'
import {
  productImportActiveResponseSchema,
  productImportJobResponseSchema,
  productImportValidateResponseSchema,
  type ProductImportJob,
  type ProductImportPreview,
} from './product-import.schemas'

export const MAX_PRODUCT_IMPORT_FILE_BYTES = 5 * 1024 * 1024
export const MAX_PRODUCT_IMPORT_PRODUCTS = 50
export const MAX_PRODUCT_IMPORT_ROWS = 200

/** Same keys/labels as the API sample CSV (`IMPORT_GRID_COLUMNS`). */
export const IMPORT_GRID_COLUMNS: Array<{ key: string; label: string }> = [
  { key: 'handle', label: 'Handle' },
  { key: 'title', label: 'Title' },
  { key: 'description', label: 'Description' },
  { key: 'brand', label: 'Brand' },
  { key: 'productCode', label: 'Product Code' },
  { key: 'price', label: 'Price' },
  { key: 'compareAtPrice', label: 'Compare At Price' },
  { key: 'stock', label: 'Stock' },
  { key: 'optionName', label: 'Option Name' },
  { key: 'optionValue', label: 'Option Value' },
  { key: 'option1Name', label: 'Option1 Name' },
  { key: 'option1Value', label: 'Option1 Value' },
  { key: 'option2Name', label: 'Option2 Name' },
  { key: 'option2Value', label: 'Option2 Value' },
  { key: 'option3Name', label: 'Option3 Name' },
  { key: 'option3Value', label: 'Option3 Value' },
  { key: 'hsn', label: 'HSN' },
  { key: 'weight', label: 'Weight' },
  { key: 'variantGrams', label: 'Variant Grams' },
  { key: 'weightUnit', label: 'Weight Unit' },
  { key: 'gstRate', label: 'GST Rate' },
  { key: 'category', label: 'Category' },
  { key: 'productType', label: 'Type' },
  { key: 'imageSrc', label: 'Image Src' },
  { key: 'imagePosition', label: 'Image Position' },
]

export const downloadProductImportTemplate = async (siteId: string) => {
  const { data } = await client.get('/sites/v1/store/manage/products/import/template', {
    params: { siteId },
    responseType: 'blob',
  })
  const blob = data instanceof Blob ? data : new Blob([data], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = 'xpress-product-import-template.csv'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export const validateProductImport = async (
  siteId: string,
  file: File,
): Promise<ProductImportPreview> => {
  const formData = new FormData()
  formData.append('file', file)
  const { data } = await client.post(
    '/sites/v1/store/manage/products/import/validate',
    formData,
    { params: { siteId } },
  )
  return productImportValidateResponseSchema.parse(data).preview
}

export const validateProductImportRows = async (
  siteId: string,
  rows: Array<Record<string, string>>,
): Promise<ProductImportPreview> => {
  const { data } = await client.post(
    '/sites/v1/store/manage/products/import/validate-rows',
    { rows },
    { params: { siteId } },
  )
  return productImportValidateResponseSchema.parse(data).preview
}

export const startProductImport = async (
  siteId: string,
  rows: Array<Record<string, string>>,
): Promise<ProductImportJob> => {
  const { data } = await client.post(
    '/sites/v1/store/manage/products/import',
    { rows },
    { params: { siteId } },
  )
  return productImportJobResponseSchema.parse(data).job
}

export const fetchProductImportJob = async (
  siteId: string,
  jobId: string,
): Promise<ProductImportJob> => {
  const { data } = await client.get(`/sites/v1/store/manage/products/import/${jobId}`, {
    params: { siteId },
  })
  return productImportJobResponseSchema.parse(data).job
}

export const fetchActiveProductImportJob = async (
  siteId: string,
): Promise<ProductImportJob | null> => {
  const { data } = await client.get('/sites/v1/store/manage/products/import/active', {
    params: { siteId },
  })
  return productImportActiveResponseSchema.parse(data).job
}

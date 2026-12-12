import { z } from 'zod'
import { siteIdQuerySchema } from '../../lib/site-id-query'

export { siteIdQuerySchema }

export const faviconAssetSchema = z.object({
  imageId: z.string(),
  originalImageId: z.string(),
})

export const faviconSeoSchema = z.object({
  metaTitle: z.string().trim().max(70, 'Meta title must be 70 characters or fewer'),
  metaDescription: z
    .string()
    .trim()
    .max(160, 'Meta description must be 160 characters or fewer'),
  llmsTxt: z.string().trim(),
  favicon: faviconAssetSchema,
})

export const putFaviconSeoBodySchema = z.object({
  faviconSeo: faviconSeoSchema,
})

export type FaviconSeo = z.infer<typeof faviconSeoSchema>

export class FaviconSeoError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'FaviconSeoError'
    this.status = status
  }
}

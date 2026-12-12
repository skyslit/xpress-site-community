import { z } from 'zod'

export const faviconSeoSchema = z.object({
  metaTitle: z.string(),
  metaDescription: z.string(),
  llmsTxt: z.string(),
  favicon: z.object({
    imageId: z.string(),
    originalImageId: z.string(),
  }),
})

export const faviconSeoResponseSchema = z.object({
  faviconSeo: faviconSeoSchema,
})

export type FaviconSeo = z.infer<typeof faviconSeoSchema>

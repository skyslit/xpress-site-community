import { z } from 'zod'

export const PAGE_TYPES = ['home', 'custom', 'product', 'category', 'link'] as const
export type PageType = (typeof PAGE_TYPES)[number]

export const objectIdStringSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{24}$/, 'A valid ObjectId is required')

export const createPageBodySchema = z.object({
  pageType: z.enum(PAGE_TYPES),
  slug: z.string().trim().min(1, 'slug is required'),
  name: z.string().trim().optional(),
  blocks: z.array(z.unknown()).optional(),
  mappedCategoryId: z.string().nullish(),
  mappedProductId: z.string().nullish(),
  linkUrl: z.string().nullish(),
})

export const updatePageBodySchema = z
  .object({
    pageType: z.enum(PAGE_TYPES).optional(),
    slug: z.string().trim().min(1).optional(),
    name: z.string().trim().optional(),
    blocks: z.array(z.unknown()).optional(),
    metaTitle: z.string().nullish(),
    metaDescription: z.string().nullish(),
    mappedCategoryId: z.string().nullish(),
    mappedProductId: z.string().nullish(),
    linkUrl: z.string().nullish(),
    order: z.number().optional(),
  })
  .refine(
    (body) =>
      body.blocks !== undefined ||
      body.pageType !== undefined ||
      body.slug !== undefined ||
      body.name !== undefined ||
      body.metaTitle !== undefined ||
      body.metaDescription !== undefined ||
      body.mappedCategoryId !== undefined ||
      body.mappedProductId !== undefined ||
      body.linkUrl !== undefined ||
      body.order !== undefined,
    { message: 'At least one field is required' },
  )

export const publishBodySchema = z
  .object({
    pageIds: z.array(z.string()).default([]),
    publishNavbar: z.boolean().optional(),
  })
  .refine((body) => body.publishNavbar === true || body.pageIds.length > 0, {
    message: 'Provide pageIds and/or publishNavbar',
  })

export const previewOpenBodySchema = z.object({
  path: z.string().optional(),
})

export class SiteBuilderError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'SiteBuilderError'
    this.status = status
  }
}

import { z } from 'zod'

export const pageTypeSchema = z.enum(['home', 'custom', 'product', 'category', 'link'])

export const builderBlockSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string().optional(),
  description: z.string().optional(),
  icon: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
})

export const builderPageSchema = z.object({
  _id: z.string(),
  siteId: z.string().optional(),
  pageType: pageTypeSchema,
  slug: z.string(),
  name: z.string(),
  blocks: z.array(builderBlockSchema).default([]),
  order: z.number().optional(),
  metaTitle: z.string().nullish(),
  metaDescription: z.string().nullish(),
  mappedCategoryId: z.string().nullish(),
  mappedProductId: z.string().nullish(),
  linkUrl: z.string().nullish(),
  isDraft: z.boolean().optional(),
  createdAt: z.unknown().optional(),
  updatedAt: z.unknown().optional(),
})

export const builderPagesResponseSchema = z.object({
  pages: z.array(builderPageSchema),
})

export const builderPageResponseSchema = z.object({
  page: builderPageSchema,
})

export const stagingPageSchema = z.object({
  _id: z.string(),
  name: z.string().optional(),
  slug: z.string().optional(),
  pageType: pageTypeSchema.optional(),
  updatedAt: z.unknown().optional(),
})

export const publishResponseSchema = z.object({
  published: z.array(z.string()),
  skipped: z.array(z.string()),
  navbarPublished: z.boolean(),
})

export const discardResponseSchema = z.object({
  discarded: z.number(),
})

export const builderDraftsResponseSchema = z.object({
  pages: z.array(stagingPageSchema),
  navbarFooter: z
    .object({
      isDraft: z.boolean(),
      updatedAt: z.unknown().optional(),
    })
    .nullable(),
})

export const previewResponseSchema = z.object({
  url: z.string(),
  endpointId: z.string(),
})

export const previewOpenResponseSchema = z.object({
  shareUrl: z.string(),
  openUrl: z.string(),
})

export type BuilderBlock = z.infer<typeof builderBlockSchema>
export type BuilderPage = z.infer<typeof builderPageSchema>
export type StagingPage = z.infer<typeof stagingPageSchema>
export type BuilderDrafts = z.infer<typeof builderDraftsResponseSchema>

export type CreateBuilderPagePayload = {
  pageType: z.infer<typeof pageTypeSchema>
  slug: string
  name?: string
  blocks?: BuilderBlock[]
  mappedCategoryId?: string | null
  mappedProductId?: string | null
  linkUrl?: string | null
}

export type UpdateBuilderPagePayload = {
  pageType?: z.infer<typeof pageTypeSchema>
  slug?: string
  name?: string
  blocks?: BuilderBlock[]
  metaTitle?: string | null
  metaDescription?: string | null
  mappedCategoryId?: string | null
  mappedProductId?: string | null
  linkUrl?: string | null
  order?: number
}

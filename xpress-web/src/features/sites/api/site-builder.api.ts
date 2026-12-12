import { z } from 'zod'
import { client } from '@/lib/http/client'
import {
  navbarFooterSchema,
  type NavbarFooter,
} from './navbar-footer.schemas'
import {
  builderDraftsResponseSchema,
  builderPageResponseSchema,
  builderPagesResponseSchema,
  discardResponseSchema,
  previewOpenResponseSchema,
  previewResponseSchema,
  publishResponseSchema,
  type BuilderDrafts,
  type BuilderPage,
  type CreateBuilderPagePayload,
  type UpdateBuilderPagePayload,
} from './site-builder.schemas'

export type BuilderNavbarFooter = NavbarFooter & {
  isDraft: boolean
  updatedAt?: unknown
}

const builderNavbarFooterClientSchema = navbarFooterSchema.extend({
  isDraft: z.boolean(),
  updatedAt: z.unknown().optional(),
})

export const fetchBuilderPages = async (siteId: string): Promise<BuilderPage[]> => {
  const { data } = await client.get('/sites/v1/builder/pages', {
    params: { siteId },
  })
  return builderPagesResponseSchema.parse(data).pages
}

export const fetchBuilderPage = async (
  siteId: string,
  pageId: string,
): Promise<BuilderPage> => {
  const { data } = await client.get(`/sites/v1/builder/pages/${pageId}`, {
    params: { siteId },
  })
  return builderPageResponseSchema.parse(data).page
}

export const createBuilderPage = async (
  siteId: string,
  payload: CreateBuilderPagePayload,
): Promise<BuilderPage> => {
  const { data } = await client.post('/sites/v1/builder/pages', payload, {
    params: { siteId },
  })
  return builderPageResponseSchema.parse(data).page
}

export const updateBuilderPage = async (
  siteId: string,
  pageId: string,
  payload: UpdateBuilderPagePayload,
): Promise<BuilderPage> => {
  const { data } = await client.put(`/sites/v1/builder/pages/${pageId}`, payload, {
    params: { siteId },
  })
  return builderPageResponseSchema.parse(data).page
}

export const deleteBuilderPage = async (
  siteId: string,
  pageId: string,
): Promise<void> => {
  await client.delete(`/sites/v1/builder/pages/${pageId}`, {
    params: { siteId },
  })
}

export const fetchBuilderDrafts = async (siteId: string): Promise<BuilderDrafts> => {
  const { data } = await client.get('/sites/v1/builder/drafts', {
    params: { siteId },
  })
  return builderDraftsResponseSchema.parse(data)
}

export const fetchBuilderNavbarFooter = async (
  siteId: string,
): Promise<BuilderNavbarFooter> => {
  const { data } = await client.get('/sites/v1/builder/navbar-footer', {
    params: { siteId },
  })
  return builderNavbarFooterClientSchema.parse(data)
}

export const saveBuilderNavbarFooter = async (
  siteId: string,
  navbarFooter: NavbarFooter,
): Promise<BuilderNavbarFooter> => {
  const { data } = await client.put('/sites/v1/builder/navbar-footer', navbarFooter, {
    params: { siteId },
  })
  return builderNavbarFooterClientSchema.parse(data)
}

export const publishBuilderPages = async (
  siteId: string,
  pageIds: string[],
  options: { publishNavbar?: boolean } = {},
): Promise<{ published: string[]; skipped: string[]; navbarPublished: boolean }> => {
  const { data } = await client.post(
    '/sites/v1/builder/pages/publish',
    { pageIds, publishNavbar: options.publishNavbar === true },
    { params: { siteId } },
  )
  return publishResponseSchema.parse(data)
}

export const discardBuilderDrafts = async (
  siteId: string,
): Promise<{ discarded: number }> => {
  const { data } = await client.post(
    '/sites/v1/builder/pages/discard',
    {},
    { params: { siteId } },
  )
  return discardResponseSchema.parse(data)
}

export const createBuilderPreview = async (
  siteId: string,
): Promise<{ url: string; endpointId: string }> => {
  const { data } = await client.post(
    '/sites/v1/builder/pages/preview',
    {},
    { params: { siteId } },
  )
  return previewResponseSchema.parse(data)
}

export const createBuilderPreviewOpen = async (
  siteId: string,
  path?: string,
): Promise<{ shareUrl: string; openUrl: string }> => {
  const { data } = await client.post(
    '/sites/v1/builder/pages/preview/open',
    { path },
    { params: { siteId } },
  )
  return previewOpenResponseSchema.parse(data)
}

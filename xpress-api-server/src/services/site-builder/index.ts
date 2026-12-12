import { ObjectId, type Document } from 'mongodb'
import { xpressSecurity } from '@skyslit/xpress-defense'
import moment from 'moment'
import { getDb } from '../../db'
import {
  normalizeNavbarFooterFromDb,
  type NavbarFooter,
} from '../site-navbar-footer/schemas'
import {
  SiteBuilderError,
  type createPageBodySchema,
  type updatePageBodySchema,
} from './schemas'
import type { z } from 'zod'
import { removeSiteLinks } from '../../lib/remove-site-links'

export const PAGES_COLLECTION = 'pages'
export const PAGES_STAGING_COLLECTION = 'pages_staging'
export const NAVBAR_STAGING_COLLECTION = 'navbar_staging'

const PREVIEW_GATE_USER_ID = 'preview.gate@xpress.site'

type CreatePageInput = z.infer<typeof createPageBodySchema>
type UpdatePageInput = z.infer<typeof updatePageBodySchema>
type PageFilter = { _id: ObjectId; siteId: ObjectId }

function siteObjectId(siteId: string) {
  return ObjectId.createFromHexString(siteId)
}

function serializeDoc<T extends Document | null>(doc: T): T | (Document & { _id: string; siteId?: string }) | null {
  if (!doc) return null
  const out: Document = { ...doc }
  if (out._id instanceof ObjectId) out._id = String(out._id)
  if (out.siteId instanceof ObjectId) out.siteId = String(out.siteId)
  return out as Document & { _id: string; siteId?: string }
}

function serializeDocs(docs: Document[]) {
  return docs.map((doc) => serializeDoc(doc)!)
}

function previewBaseDomain() {
  const domain = (process.env.PREVIEW_BASE_DOMAIN || '')
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
    .replace(/^\.+/, '')
  if (!domain) {
    throw new SiteBuilderError('PREVIEW_BASE_DOMAIN is not configured', 500)
  }
  return domain
}

/**
 * Origin of a preview endpoint: https://<id>.<PREVIEW_BASE_DOMAIN> on the hosted
 * product. Self-hosted installs serve previews from their own scheme and port:
 * PREVIEW_PUBLIC_URL=http://preview.localhost:5080 gives
 * http://<id>.preview.localhost:5080. Its host must match PREVIEW_BASE_DOMAIN,
 * which the renderer uses to recognise preview requests.
 */
export function previewEndpointOrigin(endpointId: string): string {
  const raw = (process.env.PREVIEW_PUBLIC_URL || '').trim()
  if (raw) {
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      throw new SiteBuilderError('PREVIEW_PUBLIC_URL is not a valid URL', 500)
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new SiteBuilderError('PREVIEW_PUBLIC_URL must be an http(s) URL', 500)
    }
    return `${url.protocol}//${endpointId}.${url.host}`
  }
  return `https://${endpointId}.${previewBaseDomain()}`
}

function normalizePreviewPath(path: unknown): string {
  if (typeof path !== 'string' || !path.trim()) return '/'
  let normalized = path.trim()
  if (!normalized.startsWith('/')) normalized = `/${normalized}`
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.replace(/\/+$/, '')
  }
  return normalized || '/'
}

async function upsertPageStagingBlocks(
  pageFilter: PageFilter,
  blocks: unknown,
  livePage: Document,
) {
  const stagingCollection = getDb().collection(PAGES_STAGING_COLLECTION)
  const now = new Date()
  const existing = await stagingCollection.findOne(pageFilter)

  if (existing) {
    await stagingCollection.updateOne(pageFilter, { $set: { blocks, updatedAt: now } })
  } else {
    try {
      await stagingCollection.insertOne({
        ...livePage,
        blocks,
        updatedAt: now,
      })
    } catch (error: unknown) {
      const code = typeof error === 'object' && error && 'code' in error ? (error as { code: number }).code : null
      if (code === 11000) {
        await stagingCollection.updateOne(pageFilter, { $set: { blocks, updatedAt: now } })
      } else {
        throw error
      }
    }
  }

  return stagingCollection.findOne(pageFilter)
}

async function ensureEditorPreviewEndpoint(siteId: string) {
  const db = getDb()
  const site = await db.collection('sites').findOne({ _id: new ObjectId(siteId) })
  if (!site) throw new SiteBuilderError('Site not found', 404)

  const siteIdString = String(siteId)
  let endpoint = await db.collection('preview_endpoints').findOne({
    siteId: siteIdString,
    type: 'editor-preview',
  })

  if (!endpoint) {
    const inserted = await db.collection('preview_endpoints').insertOne({
      siteId: siteIdString,
      templateSlug:
        (site as { site?: { meta?: { templateId?: string } } })?.site?.meta?.templateId ||
        'default',
      templateBranch: 'production',
      type: 'editor-preview',
      createdAt: new Date(),
    })
    endpoint = { _id: inserted.insertedId }
  }

  return endpoint
}

export async function listPages(siteId: string) {
  const pages = await getDb()
    .collection(PAGES_COLLECTION)
    .find(
      { siteId: siteObjectId(siteId) },
      {
        projection: {
          _id: 1,
          siteId: 1,
          pageType: 1,
          blocks: 1,
          slug: 1,
          name: 1,
          mappedCategoryId: 1,
          mappedProductId: 1,
          linkUrl: 1,
          metaTitle: 1,
          metaDescription: 1,
          order: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
    )
    .sort({ order: 1, createdAt: 1 })
    .toArray()

  return serializeDocs(pages)
}

export async function listStagingPages(siteId: string) {
  const pages = await getDb()
    .collection(PAGES_STAGING_COLLECTION)
    .find(
      { siteId: siteObjectId(siteId) },
      {
        projection: {
          _id: 1,
          name: 1,
          slug: 1,
          pageType: 1,
          updatedAt: 1,
        },
      },
    )
    .sort({ order: 1, createdAt: 1 })
    .toArray()

  return serializeDocs(pages)
}

export async function createPage(siteId: string, input: CreatePageInput) {
  const db = getDb()
  const siteOid = siteObjectId(siteId)

  const existingPage = await db.collection(PAGES_COLLECTION).findOne({
    siteId: siteOid,
    slug: input.slug,
  })
  if (existingPage) {
    throw new SiteBuilderError('A page with this slug already exists', 400)
  }

  if (input.pageType === 'home') {
    const existingHome = await db.collection(PAGES_COLLECTION).findOne({
      siteId: siteOid,
      pageType: 'home',
    })
    if (existingHome) {
      throw new SiteBuilderError('A home page already exists for this site', 400)
    }
  }

  const lastPage = await db.collection(PAGES_COLLECTION).findOne(
    { siteId: siteOid },
    { sort: { order: -1 } },
  )
  const nextOrder = lastPage?.order !== undefined ? Number(lastPage.order) + 1 : 0
  const now = new Date()

  const newPage: Document = {
    siteId: siteOid,
    pageType: input.pageType,
    blocks: input.blocks ?? [],
    slug: input.slug,
    name: input.name || input.slug,
    order: nextOrder,
    createdAt: now,
    updatedAt: now,
  }

  if (input.pageType === 'category' && input.mappedCategoryId) {
    newPage.mappedCategoryId = input.mappedCategoryId
  }
  if (input.pageType === 'product' && input.mappedProductId) {
    newPage.mappedProductId = input.mappedProductId
  }
  if (input.pageType === 'link' && input.linkUrl) {
    newPage.linkUrl = input.linkUrl
  }

  const result = await db.collection(PAGES_COLLECTION).insertOne(newPage)
  return serializeDoc({ _id: result.insertedId, ...newPage })
}

export async function getPage(siteId: string, pageId: string) {
  if (!ObjectId.isValid(pageId)) {
    throw new SiteBuilderError('Invalid pageId format', 400)
  }

  const pageFilter: PageFilter = {
    _id: new ObjectId(pageId),
    siteId: siteObjectId(siteId),
  }

  const stagingPage = await getDb().collection(PAGES_STAGING_COLLECTION).findOne(pageFilter)
  if (stagingPage) {
    return { ...serializeDoc(stagingPage)!, isDraft: true }
  }

  const livePage = await getDb().collection(PAGES_COLLECTION).findOne(pageFilter)
  if (!livePage) throw new SiteBuilderError('Page not found', 404)

  return { ...serializeDoc(livePage)!, isDraft: false }
}

export async function updatePage(siteId: string, pageId: string, input: UpdatePageInput) {
  if (!ObjectId.isValid(pageId)) {
    throw new SiteBuilderError('Invalid pageId format', 400)
  }

  const db = getDb()
  const pageObjectId = new ObjectId(pageId)
  const siteOid = siteObjectId(siteId)
  const pageFilter: PageFilter = { _id: pageObjectId, siteId: siteOid }

  const existingPage = await db.collection(PAGES_COLLECTION).findOne(pageFilter)
  if (!existingPage) throw new SiteBuilderError('Page not found', 404)

  const hasBlocks = input.blocks !== undefined
  const hasMetadata =
    input.pageType !== undefined ||
    input.slug !== undefined ||
    input.name !== undefined ||
    input.metaTitle !== undefined ||
    input.metaDescription !== undefined ||
    input.mappedCategoryId !== undefined ||
    input.mappedProductId !== undefined ||
    input.linkUrl !== undefined ||
    input.order !== undefined

  const metadataUpdate: Document = { updatedAt: new Date() }

  if (input.pageType !== undefined) metadataUpdate.pageType = input.pageType

  if (input.slug !== undefined) {
    if (input.slug !== existingPage.slug) {
      const slugExists = await db.collection(PAGES_COLLECTION).findOne({
        siteId: siteOid,
        slug: input.slug,
        _id: { $ne: pageObjectId },
      })
      if (slugExists) {
        throw new SiteBuilderError('A page with this slug already exists', 400)
      }
    }
    metadataUpdate.slug = input.slug
  }

  if (input.name !== undefined) metadataUpdate.name = input.name
  if (input.metaTitle !== undefined) {
    metadataUpdate.metaTitle = input.metaTitle?.trim() || null
  }
  if (input.metaDescription !== undefined) {
    metadataUpdate.metaDescription = input.metaDescription?.trim() || null
  }
  if (input.mappedCategoryId !== undefined) {
    metadataUpdate.mappedCategoryId = input.mappedCategoryId || null
  }
  if (input.mappedProductId !== undefined) {
    metadataUpdate.mappedProductId = input.mappedProductId || null
  }
  if (input.linkUrl !== undefined) metadataUpdate.linkUrl = input.linkUrl || null
  if (input.order !== undefined) metadataUpdate.order = input.order

  if (input.pageType === 'home' && existingPage.pageType !== 'home') {
    const existingHome = await db.collection(PAGES_COLLECTION).findOne({
      siteId: siteOid,
      pageType: 'home',
      _id: { $ne: pageObjectId },
    })
    if (existingHome) {
      throw new SiteBuilderError('A home page already exists for this site', 400)
    }
  }

  if (hasMetadata) {
    const result = await db.collection(PAGES_COLLECTION).updateOne(pageFilter, {
      $set: metadataUpdate,
    })
    if (result.matchedCount === 0) throw new SiteBuilderError('Page not found', 404)
    await db.collection(PAGES_STAGING_COLLECTION).updateOne(pageFilter, {
      $set: metadataUpdate,
    })
  }

  if (hasBlocks) {
    const sourcePage = hasMetadata ? { ...existingPage, ...metadataUpdate } : existingPage
    const updatedStaging = await upsertPageStagingBlocks(
      pageFilter,
      input.blocks,
      sourcePage,
    )
    if (!updatedStaging) throw new SiteBuilderError('Page not found', 404)
    return { ...serializeDoc(updatedStaging)!, isDraft: true }
  }

  const updatedPage = await db.collection(PAGES_COLLECTION).findOne(pageFilter)
  return serializeDoc(updatedPage)
}

export async function deletePage(siteId: string, pageId: string) {
  if (!ObjectId.isValid(pageId)) {
    throw new SiteBuilderError('Invalid pageId format', 400)
  }

  const db = getDb()
  const pageFilter: PageFilter = {
    _id: new ObjectId(pageId),
    siteId: siteObjectId(siteId),
  }

  const existingPage = await db.collection(PAGES_COLLECTION).findOne(pageFilter)
  if (!existingPage) throw new SiteBuilderError('Page not found', 404)
  if (existingPage.pageType === 'home') {
    throw new SiteBuilderError('Cannot delete home page', 400)
  }

  const result = await db.collection(PAGES_COLLECTION).deleteOne(pageFilter)
  await db.collection(PAGES_STAGING_COLLECTION).deleteOne(pageFilter)

  const pageIdString = String(pageId)
  await removeSiteLinks(db, siteId, { pageId: pageIdString }, moment().utc().toDate())

  if (result.deletedCount === 0) throw new SiteBuilderError('Page not found', 404)

  return { success: true, message: 'Page deleted successfully' }
}

export type BuilderNavbarFooterResponse = NavbarFooter & {
  isDraft: boolean
  updatedAt?: Date
}

export async function getBuilderNavbarFooter(
  siteId: string,
): Promise<BuilderNavbarFooterResponse> {
  const db = getDb()
  const siteOid = siteObjectId(siteId)
  const staging = await db.collection(NAVBAR_STAGING_COLLECTION).findOne({ _id: siteOid })

  if (staging) {
    const normalized = normalizeNavbarFooterFromDb(staging.navBarLinks, staging.footerLinks)
    return {
      ...normalized,
      isDraft: true,
      updatedAt: staging.updatedAt instanceof Date ? staging.updatedAt : undefined,
    }
  }

  const site = await db.collection('sites').findOne(
    { _id: siteOid },
    { projection: { 'site.navBarLinks': 1, 'site.footerLinks': 1 } },
  )
  if (!site) throw new SiteBuilderError('Site not found', 404)

  return {
    ...normalizeNavbarFooterFromDb(site.site?.navBarLinks, site.site?.footerLinks),
    isDraft: false,
  }
}

export async function putBuilderNavbarFooter(
  siteId: string,
  navbarFooter: NavbarFooter,
): Promise<BuilderNavbarFooterResponse> {
  const db = getDb()
  const siteOid = siteObjectId(siteId)
  const site = await db.collection('sites').findOne({ _id: siteOid }, { projection: { _id: 1 } })
  if (!site) throw new SiteBuilderError('Site not found', 404)

  const now = new Date()
  const setFields = {
    navBarLinks: navbarFooter.navBarLinks,
    footerLinks: navbarFooter.footerLinks,
    updatedAt: now,
  }
  const stagingCollection = db.collection(NAVBAR_STAGING_COLLECTION)
  const existing = await stagingCollection.findOne({ _id: siteOid })

  if (existing) {
    await stagingCollection.updateOne({ _id: siteOid }, { $set: setFields })
  } else {
    try {
      await stagingCollection.insertOne({
        _id: siteOid,
        ...setFields,
      })
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error && 'code' in error
          ? (error as { code: number }).code
          : null
      if (code !== 11000) throw error
      await stagingCollection.updateOne({ _id: siteOid }, { $set: setFields })
    }
  }

  return {
    navBarLinks: setFields.navBarLinks,
    footerLinks: setFields.footerLinks,
    isDraft: true,
    updatedAt: setFields.updatedAt,
  }
}

export async function listBuilderDrafts(siteId: string) {
  const db = getDb()
  const siteOid = siteObjectId(siteId)

  const [pages, navbarStaging] = await Promise.all([
    listStagingPages(siteId),
    db.collection(NAVBAR_STAGING_COLLECTION).findOne(
      { _id: siteOid },
      { projection: { updatedAt: 1 } },
    ),
  ])

  return {
    pages,
    navbarFooter: navbarStaging
      ? {
          isDraft: true as const,
          updatedAt:
            navbarStaging.updatedAt instanceof Date ? navbarStaging.updatedAt : undefined,
        }
      : null,
  }
}

export async function publishPages(
  siteId: string,
  pageIds: string[],
  options: { publishNavbar?: boolean } = {},
) {
  const db = getDb()
  const siteOid = siteObjectId(siteId)
  const published: string[] = []
  const skipped: string[] = []
  const shouldPublishNavbar = options.publishNavbar === true

  for (const pageId of pageIds) {
    const pageIdString = String(pageId)
    if (!ObjectId.isValid(pageIdString)) {
      skipped.push(pageIdString)
      continue
    }

    const pageFilter: PageFilter = {
      _id: new ObjectId(pageIdString),
      siteId: siteOid,
    }
    const staging = await db.collection(PAGES_STAGING_COLLECTION).findOne(pageFilter)
    if (!staging) {
      skipped.push(pageIdString)
      continue
    }

    const { _id: _stagingId, ...stagingWithoutId } = staging
    await db.collection(PAGES_COLLECTION).replaceOne(pageFilter, {
      ...stagingWithoutId,
      updatedAt: new Date(),
    })
    await db.collection(PAGES_STAGING_COLLECTION).deleteOne(pageFilter)
    published.push(pageIdString)
  }

  let navbarPublished = false
  if (shouldPublishNavbar) {
    const navbarStaging = await db.collection(NAVBAR_STAGING_COLLECTION).findOne({ _id: siteOid })
    if (!navbarStaging) {
      if (published.length === 0) {
        throw new SiteBuilderError('No navbar draft to publish', 400)
      }
    } else {
      const normalized = normalizeNavbarFooterFromDb(
        navbarStaging.navBarLinks,
        navbarStaging.footerLinks,
      )
      await db.collection('sites').updateOne(
        { _id: siteOid },
        {
          $set: {
            'site.navBarLinks': normalized.navBarLinks,
            'site.footerLinks': normalized.footerLinks,
            updatedAt: new Date(),
          },
        },
      )
      await db.collection(NAVBAR_STAGING_COLLECTION).deleteOne({ _id: siteOid })
      navbarPublished = true
    }
  }

  if (published.length === 0 && !navbarPublished) {
    throw new SiteBuilderError('No draft to publish', 400)
  }

  return { published, skipped, navbarPublished }
}

export async function discardDrafts(siteId: string) {
  const db = getDb()
  const siteOid = siteObjectId(siteId)
  const [pagesResult, navbarResult] = await Promise.all([
    db.collection(PAGES_STAGING_COLLECTION).deleteMany({ siteId: siteOid }),
    db.collection(NAVBAR_STAGING_COLLECTION).deleteOne({ _id: siteOid }),
  ])
  return { discarded: pagesResult.deletedCount + navbarResult.deletedCount }
}

export async function createPreview(siteId: string) {
  const endpoint = await ensureEditorPreviewEndpoint(siteId)
  const endpointId = String(endpoint._id)
  return {
    url: previewEndpointOrigin(endpointId),
    endpointId,
  }
}

export async function createPreviewOpen(siteId: string, path?: string) {
  const endpoint = await ensureEditorPreviewEndpoint(siteId)
  const origin = previewEndpointOrigin(String(endpoint._id))
  const normalized = normalizePreviewPath(path)

  const { otp, token } = await xpressSecurity.identity.initiateIdentityVerification(
    PREVIEW_GATE_USER_ID,
    '10m',
  )

  const shareUrl = `${origin}${normalized === '/' ? '' : normalized}`
  const openUrl = `${shareUrl}?otp=${encodeURIComponent(otp)}&token=${encodeURIComponent(token)}`

  return { shareUrl, openUrl }
}
